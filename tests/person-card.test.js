// 每個人的卡片（2026-12-15 規格第 3 次上線，#284）：反過來你是他的哪一種人、生日倒數（國曆、農曆、閏月、小月、2/29）、
// 本命年與犯太歲（立春換年）、兩人都順的日子、推算過程、優點（四家兩家以上同斷）、十天干的說話方式。離線可跑。
// 例子全是虛構人物：王小明（1990/8/15 06:20 台北，男）、媽媽陳美玲（民國 51/11/20 09:00，女）、阿傑、小美、阿姨、小陳。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildBazi, yongShen } from '../js/core/bazi.js';
import { personOf, needLevels, tianyiOf, quickLook, traitsOf, strengthSaid, strengthsOf, PEOPLE_ROLES } from '../js/core/people-need.js';
import { buildNatal } from '../js/core/natal.js';
import { GAN_CARD, GIVE_TIP, say } from '../js/core/people-texts.js';
import {
  backOf, backText, backKey, backNote, nextSolarBirthday, nextLunarBirthday, birthdays, birthdayLines, taisuiAhead, taisuiText, daysText, cardWhy,
} from '../js/core/person-card.js';
import { ACTIVITIES } from '../js/core/choose-days.js';
import { jargonIn, voiceProblems } from '../scripts/copy-rules.mjs';

const TODAY = { y: 2026, m: 12, d: 15 };
const XM = { date: { y: 1990, m: 8, d: 15 }, time: { h: 6, mi: 20 }, tz: 'Asia/Taipei', place: { lon: 121.5, lat: 25.04 }, fold: null };
const MOM = { date: { y: 1962, m: 11, d: 20 }, time: { h: 9, mi: 0 }, tz: 'Asia/Taipei', place: null, fold: null };
const day = (y, m, d, time = null) => ({ date: { y, m, d }, time, tz: 'Asia/Taipei', place: null, fold: null });
const o = { gender: null, sect: 1, today: TODAY };
const card = (input) => {
  const bazi = buildBazi(input, o);
  return { bazi, ys: yongShen(bazi), p: personOf(bazi) };
};
const ME = card(XM);

test('反過來：你的五行對他是哪一類、他多需要（照他的喜用）；適量就好不給等級，只說照平常相處', () => {
  // 小美 1992/7/7 甲木身弱、喜水：王小明的壬水生甲木，是她的「印」、她最需要
  const xm = card(day(1992, 7, 7));
  const b = backOf(ME.p, xm.p, xm.ys);
  assert.deepEqual(b, { role: '印', level: 'need' });
  assert.deepEqual(backText(b, { name: '小美', other: '她' }), {
    title: '你是小美的「照顧她、指點她的人」', badge: '最需要', tip: '小美最需要的就是這種人：她要拿主意時，多給她意見、陪她商量。',
  });
  assert.equal(backKey(b), '印|need');
  // 1985/1/9 戊土喜火、其次喜水：壬水是戊土的「財」、第二喜用 → 也需要
  const also = card(day(1985, 1, 9, { h: 10, mi: 0 }));
  const ba = backOf(ME.p, also.p, also.ys);
  assert.deepEqual(ba, { role: '財', level: 'also' });
  assert.deepEqual(backText(ba, { name: '阿明' }), { title: '你是阿明的「帶資源和機會給他的人」', badge: '也需要', tip: '阿明也需要這種人：有機會、有資源時，先想到他。' });
  // 阿傑 1988/3/3 丁火：壬水剋丁火，是他的「官殺」；不是他的喜用也不是忌神 → 平常，只給做法
  const aj = card(day(1988, 3, 3));
  const bj = backOf(ME.p, aj.p, aj.ys);
  assert.deepEqual(bj, { role: '官殺', level: 'normal' });
  assert.deepEqual(backText(bj, { name: '阿傑' }), { title: '你是阿傑的「給他目標、管得住他的人」', badge: '平常', tip: '該提醒他的事就提醒：他聽得進你的話。' });
  assert.equal(backKey(bj), '官殺|plain');
  // 媽媽陳美玲壬水、忌金水：王小明的壬水是她的「比劫」、她的忌神 → 不標「適量就好」、不說誰不需要誰
  const mom = card(MOM);
  const bm = backOf(ME.p, mom.p, mom.ys);
  assert.deepEqual(bm, { role: '比劫', level: 'enough' });
  // 沒給她的年紀時用上班年紀的名字；「來往」對家人不自然，一律寫相處（看媽媽時的名字見 people-life.test.js）
  assert.deepEqual(backText(bm, { name: '媽媽', other: '她' }), { title: '你是媽媽的「跟她並肩打拚的人」', badge: null, tip: '照平常相處就好。' });
  assert.equal(backText(bm, { name: '媽媽', other: '她', life: 'old' }).title, '你是媽媽的「陪她作伴的人」');
  // 平常和適量就好在註明裡是同一組（都是照平常相處），比較各時辰時不會因為這兩個不同就說「會變」
  assert.equal(backKey(bm), '比劫|plain');
  assert.equal(backKey({ role: '比劫', level: 'normal' }), backKey(bm));
});

test('反過來的註明：十二個時辰都一樣、沒有一樣、部分一樣，推測的時辰、記得的時段，各有說法', () => {
  const base = { name: '小美', other: '她' };
  assert.equal(backNote({ ...base, same: { all: true }, others: [] }), '沒填小美的出生時間：十二個時辰逐一排過，結果都一樣。');
  // 比例小到沒有別的結果（others 空）也是都一樣
  assert.equal(backNote({ ...base, same: { word: '九成' }, others: [] }), '沒填小美的出生時間：十二個時辰逐一排過，結果都一樣。');
  assert.equal(
    backNote({ ...base, same: { word: '七成' }, others: [{ key: '食傷|plain', word: '三成' }] }),
    '沒填小美的出生時間：十二個時辰逐一排過，七成的出生時間一樣；其他時辰你是「她帶的人、聽她說話的人」（三成）。',
  );
  assert.equal(
    backNote({ ...base, same: { none: true, word: '零成' }, others: [{ key: '印|need', word: '八成' }, { key: '比劫|also', word: '兩成' }] }),
    '沒填小美的出生時間：上面照年、月、日三柱看；十二個時辰逐一排過，你是她最需要的「照顧她、指點她的人」（八成）、她也需要的「跟她並肩打拚的人」（兩成）。補上出生時間才準。',
  );
  assert.equal(
    backNote({ ...base, guess: true, window: true, same: { none: true }, others: [{ key: '印|need', word: '全部' }] }),
    '小美的時辰是推測的：上面照推測的時辰看；記得的時段裡時辰逐一排過，你是她最需要的「照顧她、指點她的人」（全部）。補上出生時間才準。',
  );
});

test('國曆生日：今天起最近的一次（今天就是今天）；2/29 出生平年過 2/28、閏年照 2/29', () => {
  assert.deepEqual(nextSolarBirthday({ m: 3, d: 3 }, TODAY), { date: { y: 2027, m: 3, d: 3 }, days: 78 });
  assert.deepEqual(nextSolarBirthday({ m: 12, d: 15 }, TODAY), { date: { y: 2026, m: 12, d: 15 }, days: 0 });
  assert.deepEqual(nextSolarBirthday({ m: 12, d: 14 }, TODAY), { date: { y: 2027, m: 12, d: 14 }, days: 364 });
  assert.deepEqual(nextSolarBirthday({ m: 2, d: 29 }, TODAY), { date: { y: 2027, m: 2, d: 28 }, days: 75 });
  assert.deepEqual(nextSolarBirthday({ m: 2, d: 29 }, { y: 2027, m: 12, d: 1 }), { date: { y: 2028, m: 2, d: 29 }, days: 90 });
});

test('農曆生日：閏月出生過平常那個月；三十出生、那一年這個月只有 29 天的過廿九；過了就算明年的', () => {
  // 阿傑 1988/3/3 是正月十六：2027 年春節 2/6，正月十六是 2/21
  const aj = birthdays({ y: 1988, m: 3, d: 3 }, TODAY);
  assert.deepEqual(aj.lunar, { name: '正月十六', month: '正月', leap: false, date: { y: 2027, m: 2, d: 21 }, short: false, days: 68 });
  assert.deepEqual(birthdayLines(aj, TODAY), ['國曆生日 3/3，還有 78 天。', '農曆生日 正月十六（國曆 2027/2/21），還有 68 天。']);
  // 農曆輸入生日的人（長輩常是）農曆那行排前面
  assert.deepEqual(birthdayLines(aj, TODAY, { lunarFirst: true }), ['農曆生日 正月十六（國曆 2027/2/21），還有 68 天。', '國曆生日 3/3，還有 78 天。']);
  // 小陳 1995/10/10 是閏八月十六：2027 年沒有閏八月，照八月十六過（中秋隔天 9/16）
  const xc = birthdays({ y: 1995, m: 10, d: 10 }, TODAY);
  assert.equal(xc.lunar.leap, true);
  assert.equal(birthdayLines(xc, TODAY)[1], '農曆生日 閏八月十六（照平常的八月過，國曆 2027/9/16），還有 275 天。');
  // 1990/1/26 是臘月三十（除夕）：這一個臘月只有 29 天，過廿九（2027/2/5，也是除夕）
  const ny = birthdays({ y: 1990, m: 1, d: 26 }, TODAY);
  assert.equal(ny.lunar.short, true);
  assert.equal(birthdayLines(ny, TODAY)[1], '農曆生日 臘月三十（這個月只有 29 天，過廿九，國曆 2027/2/5），還有 52 天。');
  // 今天（冬月初七）之前的冬月初五：今年的過了，算明年的冬月初五；同一年的不寫年份
  const n = nextLunarBirthday({ month: 11, day: 5 }, TODAY);
  assert.equal(n.date.y, 2027);
  assert.ok(n.days > 300 && n.days < 400, String(n.days));
  const near = birthdays({ y: 1962, m: 12, d: 15 }, TODAY);
  assert.deepEqual(birthdayLines(near, TODAY), ['國曆生日 12/15：就是今天。', '農曆生日 冬月十九（國曆 12/27），還有 12 天。']);
  // 2/29 出生：平年那一行註明
  assert.equal(birthdayLines(birthdays({ y: 2000, m: 2, d: 29 }, TODAY), TODAY)[0], '國曆生日 2/29（平年過 2/28），還有 75 天。');
});

test('犯太歲：今年、明年（立春換年）；本命年也刑太歲要一起講；沒有就不列', () => {
  // 屬馬（午）：2026 丙午年是本命年，午午自刑也是刑太歲
  assert.deepEqual(taisuiAhead('午', TODAY), [{ year: 2026, animal: '馬', types: ['值太歲', '刑太歲'] }]);
  assert.equal(taisuiText(taisuiAhead('午', TODAY)[0], { birthYear: 1990 }), '2026（36 歲）馬年是他的本命年，也刑太歲：這一年多關心他，大事陪他商量。');
  // 屬鼠（子）：2026 馬年沖、2027 羊年害
  assert.deepEqual(taisuiAhead('子', TODAY), [{ year: 2026, animal: '馬', types: ['沖太歲'] }, { year: 2027, animal: '羊', types: ['害太歲'] }]);
  assert.equal(taisuiText({ year: 2027, animal: '羊', types: ['害太歲'] }, { birthYear: 1996, other: '她' }), '2027（31 歲）羊年她害太歲：這一年多關心她，大事陪她商量。');
  // 屬羊：2027 本命年（未不自刑）；屬狗：2027 刑太歲又破太歲，兩個一起講
  assert.equal(taisuiText(taisuiAhead('未', TODAY)[0], { birthYear: 1979, other: '她' }), '2027（48 歲）羊年是她的本命年：這一年多關心她，大事陪她商量。');
  assert.equal(taisuiText(taisuiAhead('戌', TODAY)[0], { birthYear: 1994 }), '2027（33 歲）羊年他刑太歲、破太歲：這一年多關心他，大事陪他商量。');
  // 屬虎：今年、明年都沒有
  assert.deepEqual(taisuiAhead('寅', TODAY), []);
  // 立春換年：2027/1/20 還是馬年（2027/2/4 立春），看 2026、2027；2/10 已經是羊年，看 2027、2028
  assert.deepEqual(taisuiAhead('子', { y: 2027, m: 1, d: 20 }).map((x) => x.year), [2026, 2027]);
  assert.deepEqual(taisuiAhead('子', { y: 2027, m: 2, d: 10 }).map((x) => x.year), [2027]);
});

test('兩人都順的日子：照日期排（不照分數）；沒有就照平常聯絡', () => {
  const days = [{ iso: '2027-01-22', label: '1/22（五）' }, { iso: '2026-12-29', label: '12/29（二）' }];
  assert.equal(daysText(days, 45), '接下來 45 天，兩人都順的日子：12/29（二）、1/22（五）。');
  assert.equal(days[0].iso, '2027-01-22', '不改動傳進來的陣列');
  assert.equal(daysText([], 45), '接下來 45 天沒有兩人都順的日子：有事照平常聯絡。');
  // 擇日用「見面、找人商量」：不是面試（赴任、正官日）也不是約會（嫁娶、配偶星）——家人朋友不是情侶
  const meet = ACTIVITIES.find((a) => a.id === 'meet');
  assert.deepEqual(meet.dayYi, ['會親友']);
  assert.notEqual(meet.shishen, 'spouse');
  assert.ok(!meet.dayYi.includes('嫁娶') && !meet.dayYi.includes('赴任'));
});

test('推算過程：五行生剋、喜用定重要度、天乙貴人、生肖；他的喜用排不出來時少「反過來」那一行；不替人貼標籤', () => {
  // 阿姨庚金：對王小明是印、王小明的忌神；屬羊是貴人生肖、和屬馬六合。V2 A3 前用 1979/6/2（中和盤），
  // 次要喜用不取互剋的以後水變成她的第二喜用，「平常」那一句測不到，換成身強、喜火木的 1979/8/11
  const ay = card(day(1979, 8, 11));
  const levels = needLevels(ME.p.dm, ME.ys);
  const tianyi = tianyiOf(ME.p);
  const fwd = quickLook(ME.p, levels, ay.p, { tianyi });
  const back = backOf(ME.p, ay.p, ay.ys);
  const why = cardWhy({ me: ME.p, other: ay.p, myYs: ME.ys, hisYs: ay.ys, fwd, back, tianyi, name: '阿姨' });
  assert.equal(why[0], '阿姨出生那天的天干是庚（五行屬金），對你的日主壬水是「印」；這一類對你是適量就好（忌神「金、水」）。');
  assert.equal(why[1], '反過來：你的日主五行水對阿姨是「食傷」；這一類對阿姨是平常（不是喜用也不是忌神）。');
  assert.equal(why[2], '天乙貴人：你的日干壬、年干庚查表，貴人在卯、巳、丑、未（屬兔、蛇、牛、羊），阿姨屬羊是貴人生肖。生肖：你屬馬、阿姨屬羊，兩人六合。');
  assert.equal(why.length, 5);
  // 「適量就好」寫成「這一類」對你怎樣，不寫成「阿姨」怎樣
  assert.doesNotMatch(why.join(''), /阿姨(是|就是)?適量就好|不是你的貴人/);
  // 沒有好記號就只講生肖，不寫「不是貴人」
  const aj = card(day(1988, 3, 3));
  const wj = cardWhy({ me: ME.p, other: aj.p, myYs: ME.ys, hisYs: null, fwd: quickLook(ME.p, levels, aj.p, { tianyi }), back: null, tianyi, name: '阿傑' });
  assert.equal(wj.length, 4);
  assert.equal(wj[0], '阿傑出生那天的天干是丁（五行屬火），對你的日主壬水是「財」；這一類對你是最需要（第一喜用「火」）。');
  assert.equal(wj[1], '天乙貴人：你的日干壬、年干庚查表，貴人在卯、巳、丑、未（屬兔、蛇、牛、羊）。生肖：你屬馬、阿傑屬龍。');
  const ty = card(day(1985, 1, 9, { h: 10, mi: 0 })); // 戊土：第二喜用那一行
  const wy = cardWhy({ me: ME.p, other: ty.p, myYs: ME.ys, hisYs: ty.ys, fwd: quickLook(ME.p, levels, ty.p, { tianyi }), back: backOf(ME.p, ty.p, ty.ys), tianyi, name: '阿明' });
  assert.match(wy[1], /這一類對阿明是也需要（第二喜用「水」）。$/);
  // 立春到過年之間出生：兩人合沖照的是哪一種生肖，這裡寫得出來
  const ya = card({ ...day(2026, 2, 10, { h: 10, mi: 0 }), animalYear: 'exact' });
  const yw = cardWhy({ me: ME.p, other: ya.p, myYs: ME.ys, hisYs: null, fwd: quickLook(ME.p, levels, ya.p, { tianyi }), back: null, tianyi, name: '小芽' });
  assert.match(yw[1], /生肖：你屬馬、小芽屬馬（立春後、過年前出生，照過年算屬蛇）/);
  // 孩子（小安 2011/9/9，屬兔，在王小明的貴人表上）：第一段不標貴人生肖，這裡寫查到了、為什麼不標
  const an = card(day(2011, 9, 9, { h: 8, mi: 0 }));
  const kq = quickLook(ME.p, levels, an.p, { tianyi });
  assert.equal(kq.tianyi, true);
  const wk = cardWhy({ me: ME.p, other: an.p, myYs: ME.ys, hisYs: an.ys, fwd: kq, back: backOf(ME.p, an.p, an.ys), tianyi, name: '小安', kid: true });
  assert.equal(wk[2], '天乙貴人：你的日干壬、年干庚查表，貴人在卯、巳、丑、未（屬兔、蛇、牛、羊），小安屬兔也在表上；貴人講的是幫得上你的人，看孩子不標。生肖：你屬馬、小安屬兔。');
  assert.doesNotMatch(wk.join(''), /是貴人生肖/);
});

test('十天干的優點、說話方式：十個都有、比喻和八字卡一樣；看得到的字沒有術語、沒有猜測語；不認得的天干報錯', () => {
  assert.deepEqual(Object.keys(GAN_CARD), ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸']);
  assert.deepEqual(Object.values(GAN_CARD).map((g) => g.image), ['大樹', '藤蔓', '太陽', '燭光', '高山', '田園', '刀劍', '珠寶', '大江大海', '雨露']);
  for (const gan of Object.keys(GAN_CARD)) {
    for (const O of ['他', '她', '對方']) {
      const t = traitsOf(gan, O);
      assert.equal(t.talk.length, 2, gan);
      for (const s of [t.good, ...t.talk]) {
        assert.deepEqual(jargonIn(s), [], s);
        assert.deepEqual(voiceProblems(s), [], s);
        assert.doesNotMatch(s, /undefined|\$\{/, s);
      }
    }
    // 說話方式不能每一型都一樣
    assert.equal(new Set(Object.keys(GAN_CARD).map((g) => traitsOf(g).talk.join())).size, 10);
  }
  assert.throws(() => traitsOf('子'), /沒有「子」這個天干/);
  assert.throws(() => traitsOf('constructor'), /沒有「constructor」這個天干/);
});

test('優點（規格：「兩家以上一致的長處」）：八字、占星、生命靈數、瑪雅四家，兩家以上同斷才寫，點名是哪幾家；血型只算半家', () => {
  // 各家說了什麼（手算對過表）：阿傑 1988/3/3——八字丁火「細膩敏感」「好學」、太陽雙魚座「會照顧人」「細膩敏感」、
  // 生命靈數 5「愛冒險」「人緣好」、瑪雅共振白巫師「細膩敏感」「有魅力」→ 細膩敏感三家同斷，其他都只有一家
  const SUN = (sign) => ({ sun: { sign, certain: true } });
  const aj = { gan: '丁', natal: SUN(11), date: { y: 1988, m: 3, d: 3 } };
  assert.deepEqual(strengthSaid({ gan: '丁', sun: 11, date: aj.date }).map((x) => x.source), ['八字：日主丁火', '占星：太陽雙魚座', '生命靈數 5', '瑪雅：銀河印記共振白巫師']);
  const a = strengthsOf(aj);
  assert.deepEqual(a.lines, ['「細膩敏感、直覺強」：察覺力強，別人沒說出口的他感覺得到（八字、占星、瑪雅三家同斷）。']);
  assert.equal(a.late, null);
  assert.equal(a.cusp, null);
  assert.equal(a.why, '優點怎麼挑：八字（日主丁火）：「細膩敏感、直覺強」「好學、有貴人」；占星（太陽雙魚座）：「細膩敏感、直覺強」「會照顧人、重家庭」；'
    + '生命靈數 5：「愛冒險、求變化」「人緣好、善交際」；瑪雅（銀河印記共振白巫師）：「細膩敏感、直覺強」「有魅力、桃花多」。兩家以上同斷、最明顯的是「細膩敏感、直覺強」。'
    + '只看不受出生時辰影響的這幾家（上升星座、紫微命宮、八字十神會跟著時辰變，不算）；血型是流行文化，只算半家。');
  // 晚上 11 點以後出生換成戊土（穩重、自律）：細膩敏感還有占星、瑪雅兩家，優點不變 → late 是 null，換類那句不提優點
  assert.equal(strengthsOf({ ...aj, lateGan: '戊' }).late, null);

  // 兩項都過門檻：照家數排，一樣多照固定順序；小陳 1995/10/10 甲木、天秤座、生命靈數 8、瑪雅磁性白狗
  const chen = { gan: '甲', natal: SUN(6), date: { y: 1995, m: 10, d: 10 } };
  // 弱點要誰補拿 top 比對個性：和畫面上的優點同一份、同一個順序
  assert.deepEqual(a.top, [{ tag: 'sensitive', label: '細膩敏感、直覺強' }]);
  assert.deepEqual(strengthsOf(chen).top.map((e) => e.tag), ['lead', 'social']);
  assert.deepEqual(strengthsOf(chen, { other: '她' }).lines, [
    '「有主見、能帶頭」：能拍板、敢扛責任，事情亂的時候大家會看她（八字、生命靈數兩家同斷）。',
    '「人緣好、善交際」：人緣好，資訊和機會常常從人來（占星、瑪雅兩家同斷）。',
  ]);
  // 晚上 11 點以後換成乙木（人緣好、會照顧人）：主見只剩生命靈數一家，優點換了 → late 給新的兩項（照家數排）
  assert.deepEqual(strengthsOf({ ...chen, lateGan: '乙' }).late, ['人緣好、善交際', '會照顧人、重家庭']);
  // 同樣兩項只是排名對調不算換：小美 1992/7/7 甲木、巨蟹座、8、共振黃太陽 → 晚上 11 點換乙木，還是「主見」「照顧人」兩項
  assert.equal(strengthsOf({ gan: '甲', lateGan: '乙', natal: SUN(3), date: { y: 1992, m: 7, d: 7 } }).late, null);

  // 血型算半家：和一家一起說（1.5）不夠；和兩家一起說，照「兩家同斷，血型也這樣說」講，不說成三家
  assert.deepEqual(strengthsOf({ ...aj, bloodType: 'O' }).lines, a.lines, 'O 型的「人緣好」只有生命靈數一家陪：不算');
  assert.deepEqual(strengthsOf({ ...aj, bloodType: 'A' }).lines, ['「細膩敏感、直覺強」：察覺力強，別人沒說出口的他感覺得到（八字、占星、瑪雅三家同斷，血型也這樣說）。']);
  assert.match(strengthsOf({ ...chen, bloodType: 'O' }).lines[0], /（八字、生命靈數兩家同斷，血型也這樣說）。$/);
  assert.match(strengthsOf({ ...aj, bloodType: 'A' }).why, /血型 A 型（流行文化）：「自律負責、守規矩」「細膩敏感、直覺強」/);

  // 一項都沒對上：照實講，再給八字一家的看法當參考（1980/1/4 丙火、摩羯座、5、各家說的都不一樣）
  const none = strengthsOf({ gan: '丙', natal: SUN(9), date: { y: 1980, m: 1, d: 4 } }, { other: '對方' });
  assert.deepEqual(none.lines, ['各家說法不一，沒有兩家同斷的長處；只看八字的話，對方像太陽：熱情大方、有感染力、肯照顧人。']);
  assert.match(none.why, /。沒有一項兩家以上同斷。只看不受出生時辰影響/);
  // 方向相反的兩項都上榜：兩項照列，再補一句兩股力量都在（1980/9/7 癸水、處女座、7、瑪雅）
  assert.deepEqual(strengthsOf({ gan: '癸', natal: SUN(5), date: { y: 1980, m: 9, d: 7 } }).lines, [
    '「細膩敏感、直覺強」：察覺力強，別人沒說出口的他感覺得到（八字、瑪雅兩家同斷）。',
    '「愛思考、會分析」：看得透、會抓重點，適合解決複雜的問題（占星、生命靈數兩家同斷）。',
    '理性和感性兩股力量都在：做決定時腦袋和心常常拉扯。',
  ]);
  // 這個人做過測驗、測驗說不像（情緒穩定 80：不算細膩敏感）：和綜合解讀一樣不算，照實講是測驗否決的
  const quiz = { v: 1, big5: { E: 50, A: 50, C: 50, S: 80, O: 50 }, riasec: { R: 50, I: 50, A: 50, S: 50, E: 50, C: 50 } };
  const vetoed = strengthsOf({ ...aj, quiz }, { other: '她' });
  assert.deepEqual(vetoed.lines, ['兩家以上同斷的「細膩敏感、直覺強」，她的測驗說不像，先不算；只看八字的話，她像燭光：溫暖細膩、想得深、專業做得精。']);
  assert.match(vetoed.why, /。「細膩敏感、直覺強」兩家以上同斷，但測驗說不像，不算。只看/);
  // 沒有星盤（排不出來）：少一家照樣算，推算過程不出現占星
  const noSun = strengthsOf({ gan: '丁', date: aj.date });
  assert.deepEqual(noSun.lines, ['「細膩敏感、直覺強」：察覺力強，別人沒說出口的他感覺得到（八字、瑪雅兩家同斷）。']);
  assert.doesNotMatch(noSun.why, /占星/);

  // 換星座那天、沒填出生時間（真的星盤：1985/1/20 太陽在世界時 02:57、台北 10:57 進水瓶座，當天大半天是水瓶）：
  // 主星座取水瓶（和今日、時運同一個取法）；10:57 以前是摩羯座，優點會多一項 → 註明
  const cusp = strengthsOf({ gan: '己', natal: buildNatal(day(1985, 1, 20)), date: { y: 1985, m: 1, d: 20 } });
  assert.deepEqual(cusp.lines, ['「有主見、能帶頭」：能拍板、敢扛責任，事情亂的時候大家會看他（生命靈數、瑪雅兩家同斷）。']);
  // 穩重踏實是占星也有說的（主要看的），排在只有生命靈數、瑪雅說的前面（V2 6G）
  assert.equal(cusp.cusp, '換星座那天出生：10:57 以前出生的話是摩羯座，優點換成「穩重踏實」「有主見、能帶頭」：問到出生時間再查一次。');
  // 換座時間在下午：當天大半天是前一座，以後出生的才換；優點換不換照實算，不換就不註明
  const after = (options, switchLocal) => ({ sun: { sign: options[0], certain: false, options, switchLocal } });
  assert.equal(strengthsOf({ ...aj, natal: after([11, 0], '15:00') }).cusp, '換星座那天出生：15:00 以後出生的話是牡羊座，優點換成「細膩敏感、直覺強」「愛冒險、求變化」：問到出生時間再查一次。');
  assert.equal(strengthsOf({ ...aj, natal: after([3, 11], '09:30') }).cusp, null, '雙魚和巨蟹都說細膩敏感：優點不變');

  // 看得到的字：沒有術語、沒有猜測語；不認得的天干報錯，不默默少算一家
  for (const s of [...a.lines, ...strengthsOf(chen).lines, ...none.lines, ...vetoed.lines, cusp.cusp]) {
    assert.deepEqual(jargonIn(s), [], s);
    assert.deepEqual(voiceProblems(s), [], s);
  }
  assert.throws(() => strengthsOf({ gan: '子', date: aj.date }), /沒有「子」這個天干/);
});

test('反過來的做法：五種人都有、看得懂；代名詞照性別換', () => {
  assert.deepEqual(Object.keys(GIVE_TIP), PEOPLE_ROLES);
  for (const role of PEOPLE_ROLES) {
    const s = say(GIVE_TIP, role, '她');
    assert.ok(s.includes('她'), s);
    assert.deepEqual(jargonIn(s), [], s);
    assert.deepEqual(voiceProblems(s), [], s);
  }
});
