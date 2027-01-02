// 學齡前的孩子，看畫面、收到圖卡的都是大人（2027-01-02）。學齡前的字改成講給爸媽聽之後，「你」只有看別人的盤時才換成名字：
// 1. 匿名版一律寫「你」：孩子的匿名圖卡寫「幫你把作息帶穩的人」，整本報告有 74 種這樣的句子。
// 2. App 主人自己就是小小孩（第一位填的是寶寶）：整個 App 寫「現在多陪你玩」。
// 這裡守兩件事：該寫名字或「孩子」的地方沒有漏；換了稱呼以後，原本寫給大人自己看的段落（從命盤看爸媽、每個人的卡片、「我的」頁的星盤說明）
// 也換成照顧的人做得到的事。怎麼叫由 core/you-name.js 的 callOf 一個地方決定（tests/you-name.test.js）。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { yongShen } from '../js/core/bazi.js';
import { FIXED_DATE_FIX } from '../js/core/choose-days.js';
import { memberOf, seenFromMe } from '../js/core/family.js';
import { needLevels, personOf, quickLook, quickText } from '../js/core/people-need.js';
import { backText } from '../js/core/person-card.js';
import { reminderEvents } from '../js/core/reminders.js';
import { fixedDateFor } from '../js/core/timing-life.js';
import { youTo } from '../js/core/you-name.js';
import { lifeAt } from '../js/core/life-stage.js';
import { ASPECT_PLAIN, ASPECT_TOT, elementBalance } from '../js/core/zodiac.js';
import { jargonIn, voiceProblems } from '../scripts/copy-rules.mjs';
import { PEOPLE, chartsOf } from './helpers/people.js';
import { overviewOf } from './helpers/overview.js';
import { reportOf } from './helpers/report.js';
import { totBad } from './helpers/tot.js';

const TODAY = { y: 2026, m: 12, d: 18 };
const TIMES = [{ h: 6, mi: 20 }, { h: 14, mi: 0 }, { h: 10, mi: 0 }, null, { h: 19, mi: 45 }, { h: 2, mi: 30 }];
/** 第 k 位 0～5 歲的虛構孩子（2021 年 1 月起每隔 74 天一位） */
const kid = (k, more = {}) => {
  const t = new Date(Date.UTC(2021, 0, 20 + k * 74));
  return { name: '小芽', fullName: '', date: { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() }, time: TIMES[k % 6], gender: k % 2 ? '男' : '女', ...more };
};
const KIDS = Array.from({ length: 28 }, (_, k) => kid(k));
const tagOf = (p) => `${p.date.y}/${p.date.m}/${p.date.d}${p.time ? ` ${p.time.h} 時` : ' 沒填時間'}`;
/** 這句話有沒有在叫看的人「你」：「」裡的對話、「你們」不算（和畫面換名字同一條規則） */
const callsYou = (t) => youTo(t, '＊') !== t;
/** 一份資料裡所有的字（圖卡、報告是一層一層包起來的） */
function strings(x, out = []) {
  if (typeof x === 'string') out.push(x);
  else if (x && typeof x === 'object' && !(x instanceof Set)) for (const v of Object.values(x)) strings(v, out);
  return out;
}
const youIn = (x) => [...new Set(strings(x).filter(callsYou))];

test('圖卡、整本報告：匿名的寫「孩子」，App 主人就是小小孩時寫名字（名字沒改過的也寫「孩子」）；收到的是大人，都不寫「你」', async () => {
  const bad = new Map();
  let full = 0;
  for (const [k, p0] of KIDS.entries()) {
    const name = ['小芽', '我', '未命名'][k % 3];
    const p = { ...p0, name, self: true };
    // 圖卡上提到孩子的句子一個人沒幾句，28 位都看；整本報告一位要排十幾頁，看 7 位
    const r = k % 4 ? await overviewOf(p, TODAY) : await reportOf(p, TODAY);
    for (const [what, x] of [['圖卡', r.spec], ['匿名圖卡', r.anon], ['報告', r.report], ['匿名報告', r.hidden]]) {
      for (const t of youIn(x)) bad.set(t, `${what} ${tagOf(p)}`);
    }
    if (name === '小芽') assert.deepEqual(strings([r.anon, r.hidden]).filter((t) => t.includes(name)), [], tagOf(p));
    if (!r.report) continue;
    // 稱呼真的換過去了，不是整句不見
    assert.ok(strings(r.hidden).some((t) => t.includes('孩子')), tagOf(p));
    assert.ok(strings(r.report).some((t) => t.includes(name === '小芽' ? '小芽' : '孩子')), tagOf(p));
    full += 1;
  }
  assert.equal(full, 7);
  assert.deepEqual([...bad].slice(0, 12), [], `共 ${bad.size} 句`);
});

test('行事曆提醒：主人是小小孩時，標題看得出是誰的（手機跳通知只看得到標題），內文不寫「你」；大人照舊不寫名字', () => {
  const OWN = ['months', 'years', 'kin']; // 這三種是這個人自己的事；水逆、日月食是大家都一樣的
  const eventsOf = (p, name) => {
    const { bazi, ziwei, natal } = chartsOf(p, TODAY);
    return reminderEvents({ bazi, ziwei, natal, birth: p.date, today: TODAY, gender: p.gender, personId: 'me', name, self: true });
  };
  let n = 0;
  for (const p of KIDS.filter((_, i) => i % 3 === 0)) {
    for (const [name, call] of [['小芽', '小芽'], ['我', '孩子']]) {
      for (const e of eventsOf(p, name)) {
        for (const t of [e.title, e.desc]) assert.ok(!callsYou(t), `${tagOf(p)} ${t}`);
        if (!OWN.includes(e.kind)) continue;
        assert.ok(e.title.includes(`（${call}）`), `${tagOf(p)} ${e.title}`);
        n += 1;
      }
    }
  }
  assert.ok(n > 40, `只看到 ${n} 個`);
  for (const e of eventsOf(PEOPLE.王小明, '我')) assert.doesNotMatch(e.title, /（(?:我|孩子|你)）/, e.title);
});

test('家人關係「從命盤看這位家人」：「我」是小小孩時寫怎麼陪、怎麼帶，不寫界線、觀念差異、靠經營；另一半和子女不看', () => {
  const ADULT = /界線|觀念|聚少離多|經營|不常說出口|操心|強勢|主導|心結|溝通|互相幫助/;
  const KINDS = ['感情在心裡', '多在一起', '容易鬧脾氣', '相處的時間容易少', '在孩子面前多留意', '感情很親', '規矩先講好', '牽掛多'];
  const seen = new Set();
  for (let k = 0; k < 70; k += 1) {
    const p = kid(0);
    const t = new Date(Date.UTC(2021, 1, 20 + k * 30));
    Object.assign(p, { date: { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() }, time: TIMES[k % 6], gender: k % 2 ? '男' : '女' });
    const { bazi, ziwei } = chartsOf(p, TODAY);
    const me = memberOf({ id: 'me', name: '小芽', self: true, gender: p.gender, bazi, ys: yongShen(bazi), year: TODAY.y });
    assert.equal(me.tot, true, tagOf(p));
    for (const [relation, gender] of [['parent', '男'], ['parent', '女'], ['parent', ''], ['elder', '女'], ['sibling', '男'], ['friend', '女']]) {
      for (const { text } of seenFromMe(me, relation, gender, { ziwei, year: TODAY.y }).lines) {
        const x = youTo(text, '小芽');
        const at = `${tagOf(p)} ${relation}${gender} ${x}`;
        assert.ok(!callsYou(x), at);
        assert.doesNotMatch(x, ADULT, at);
        assert.equal(totBad(x), null, at);
        for (const key of KINDS) if (x.includes(key)) seen.add(key);
      }
    }
    for (const relation of ['spouse', 'child']) assert.equal(seenFromMe(me, relation, '女', { ziwei, year: TODAY.y }), null);
  }
  assert.deepEqual(KINDS.filter((x) => !seen.has(x)), [], '沒走到的句子');
});

test('每個人的卡片：「我」是小小孩時，第一段用名字、反過來那一句是照顧的大人做得到的事；15 歲的「我」照舊', () => {
  for (const role of ['印', '比劫', '食傷', '財', '官殺']) {
    const at = { name: '媽媽', other: '她', life: 'work', kid: true };
    const tot = backText({ role, level: 'need' }, { ...at, myLife: 'tot' });
    const young = backText({ role, level: 'need' }, { ...at, myLife: 'young' });
    assert.deepEqual([tot.title, tot.badge], [young.title, null], role);
    assert.match(tot.tip, /孩子/, role);
    assert.doesNotMatch(tot.tip, /你|跟她學|商量|自己的事|近況|告訴/, `${role} ${tot.tip}`);
    assert.notEqual(tot.tip, young.tip, role);
    assert.doesNotMatch(young.tip, /孩子/, `${role} ${young.tip}`);
    for (const x of [totBad(tot.tip), ...voiceProblems(tot.tip), ...jargonIn(tot.tip)]) assert.equal(x, null, `${role} ${tot.tip}`);
  }
  for (const p of KIDS) {
    const me = chartsOf(p, TODAY).bazi;
    const levels = needLevels(me.dayMaster.wx, yongShen(me));
    for (const who of ['媽媽', '王小明', '阿嬤']) {
      const his = PEOPLE[who];
      const t = quickText(quickLook(personOf(me), levels, personOf(chartsOf(his, TODAY).bazi)), { pron: '小芽', other: '她', name: who, life: 'tot', otherLife: lifeAt(his.date.y, TODAY.y) });
      assert.deepEqual(youIn(t), [], `${tagOf(p)} × ${who}`);
      assert.ok(!t.title.includes('你'), t.title); // 引號裡的稱呼畫面不會換，要一開始就寫名字
    }
  }
});

test('「我的」頁的星盤說明：學齡前寫大人怎麼帶，不寫理財、顧事業、逼自己成長；個數照算，6 歲以上照舊', () => {
  const ADULT = /理財|事業|工作|週末|逼|道理|規劃|練習說/;
  const seen = new Set();
  // 十顆星全擠在同一個星座的假星盤，12 個星座各一張：元素四種（最多、沒有各一句）、模式三種都走得到；再加幾張真的星盤
  const packed = Array.from({ length: 12 }, (_, sign) => ({ positions: Object.fromEntries(Array.from({ length: 10 }, (__, i) => [i, { sign }])) }));
  for (const natal of [...packed, ...KIDS.filter((x) => x.time).slice(0, 6).map((p) => chartsOf(p, TODAY).natal)]) {
    const [a, b] = [elementBalance(natal, true), elementBalance(natal)];
    assert.deepEqual([a.el, a.md, a.total, a.lines.length], [b.el, b.md, b.total, b.lines.length]);
    for (const [i, t] of a.lines.entries()) {
      const [head, say] = t.split('：');
      assert.equal(head, b.lines[i].split('：')[0]);
      assert.notEqual(t, b.lines[i]);
      assert.doesNotMatch(say, ADULT, t);
      assert.equal(totBad(say), null, t);
      for (const x of say.replace('。', '').split('；')) seen.add(x);
    }
  }
  assert.equal(seen.size, 11, [...seen].join('／'));
  // 相位：換掉的三種鍵要對得到原本的表（打錯字會默默用回大人那一句），沒換的兩種對孩子也通
  assert.deepEqual(Object.keys(ASPECT_TOT).filter((k) => k in ASPECT_PLAIN), ['六分相', '四分相', '對分相']);
  for (const [k, t] of Object.entries({ ...ASPECT_PLAIN, ...ASPECT_TOT })) {
    assert.doesNotMatch(t, ADULT, `${k} ${t}`);
    assert.equal(totBad(t), null, `${k} ${t}`);
  }
});

test('擇日「日子改不了怎麼辦」：學齡前寫大人替孩子準備，不寫簽名、文件，也不叫孩子給自己一個儀式', () => {
  const { steps } = fixedDateFor(FIXED_DATE_FIX, 'tot');
  assert.equal(steps.length, FIXED_DATE_FIX.steps.length);
  for (const t of steps) {
    assert.doesNotMatch(t, /簽名|開幕|遞件|文件|身體睡飽|給自己|儀式/, t);
    assert.equal(totBad(t), null, t);
  }
  assert.match(steps.join(''), /讓孩子睡飽/);
  assert.match(steps.join(''), /幫孩子穿喜用色的衣服/);
});
