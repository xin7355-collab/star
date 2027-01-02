// 紫微星的白話照被看的人的年紀講，和「這些特質會表現在＿」的接法（第二十一輪）。離線可跑。
// 2026-12-18 用虛構的人重現：小寶（2020/5/5 10:00 男，6 歲）12 宮放大說明田宅「次桃花，…表現在家庭與居住環境上」、
// 官祿「蔭星，有長者風範，…表現在讀書與學業上」、疾厄「慾望與好奇心強」；小安（2011/9/9 08:00 女，15 歲）老師卡和紫微工具
// 命宮「欲望也強，懂得享受」、綜合解讀人際「慾望強」；阿嬤（1945/2/2 07:00 女，81 歲）父母宮「次桃花」；
// 王小明（1990/8/15 06:20 男）兄弟宮「…同事與合作夥伴之間上」；每個年紀都看得到太陽「適合公眾舞台」，
// 「適合……」卻只在命宮、官祿、財帛講（第二十輪）。判斷不變，只換講法；大人的次桃花、慾望、長者風範照講

import test from 'node:test';
import assert from 'node:assert/strict';
import { buildZiwei, flowMonthRange, starTextOf } from '../js/core/ziwei.js';
import { ZIWEI_STARS, STAR_KEYWORDS, PALACE_DOMAIN, zwStar, starKeywords, onDomain, palaceDomain } from '../js/core/reading-texts.js';
import { mingPatterns, sanFang } from '../js/core/ziwei-pattern.js';
import { ziweiSummary } from '../js/core/ziwei-summary.js';
import { ziweiMaster } from '../js/core/master-texts.js';
import { buildReading } from '../js/core/reading.js';
import { lifeAt } from '../js/core/age.js';
import { voiceProblems } from '../scripts/copy-rules.mjs';
import { lintMaster } from './helpers/copy-lint.js';
import { totBad } from './helpers/tot.js';

const TODAY = { y: 2026, m: 12, d: 18 };
const STARS = Object.keys(ZIWEI_STARS);
const PALACES = Object.keys(PALACE_DOMAIN);
const LIVES = ['tot', 'young', 'work', 'old'];
// 孩子看不寫的字：感情桃花、慾望、理財、長者風範（像長輩）、「感情上」（看孩子會讀成談戀愛）、適合什麼
const KID_BAD = /桃花|[慾欲]望|理財|長者風範|像長輩|感情上|適合/;
const OLD_BAD = /桃花|適合/;
const chart = (date, h, mi, gender) => buildZiwei({ date, time: { h, mi }, tz: 'Asia/Taipei', place: null }, { gender, at: TODAY, flows: flowMonthRange(TODAY) });

test('「這些特質會表現在＿」：兄弟宮管的「…之間」後面不接「上」，其他宮照接（三個年紀、12 宮）', () => {
  for (const life of LIVES) {
    for (const p of PALACES) {
      const on = onDomain(p, life);
      assert.doesNotMatch(`這些特質會表現在${on}。`, /之間上/, `${life} ${p}`);
      if (p !== '兄弟') assert.equal(on, `${palaceDomain(p, life)}上`, `${life} ${p}`);
    }
  }
  assert.equal(onDomain('兄弟'), '兄弟姊妹、同事與合作夥伴之間');
  assert.equal(onDomain('兄弟', 'young'), '兄弟姊妹、同學之間');
  assert.equal(onDomain('兄弟', 'old'), '兄弟姊妹、老朋友之間');
  assert.equal(onDomain('不存在的宮'), '這一宮的事上');
});

test('星的一句白話：孩子不寫桃花、慾望、理財、長者風範，長輩不寫桃花，每個年紀都不寫「適合……」；沒有自己寫法的星照原句', () => {
  for (const name of STARS) {
    const [tot, young, work, old] = LIVES.map((life) => starTextOf(name, life));
    for (const t of [tot, young, work, old]) assert.ok(t.length > 5 && t.endsWith('。'), `${name}：${t}`);
    assert.doesNotMatch(work, /適合/, `大人 ${name}：${work}`);
    for (const t of [tot, young]) assert.doesNotMatch(t, KID_BAD, `孩子 ${name}：${t}`);
    assert.equal(totBad(tot), null, `學齡前 ${name}：${tot}`);
    assert.doesNotMatch(old, OLD_BAD, `長輩 ${name}：${old}`);
    for (const t of [tot, young, old]) assert.deepEqual(voiceProblems(t), [], t);
  }
  assert.equal(starTextOf('太陽'), '光明熱情，樂於付出、重名譽，在人群裡最能發光。');
  // 只換講法：換了的星只有這幾顆；大人的次桃花、慾望照講（星本來的意思）
  assert.deepEqual(STARS.filter((n) => starTextOf(n, 'young') !== starTextOf(n)), ['廉貞', '太陰', '貪狼', '天梁']);
  assert.deepEqual(STARS.filter((n) => starTextOf(n, 'old') !== starTextOf(n)), ['廉貞']);
  // 學齡前（2027-01-02）：講道理、存錢、表達意見這類事還早，八顆星另外寫，其他和上學的孩子同一句
  assert.deepEqual(STARS.filter((n) => starTextOf(n, 'tot') !== starTextOf(n, 'young')), ['武曲', '天府', '太陰', '巨門', '天相', '天梁', '七殺', '破軍']);
  assert.match(starTextOf('廉貞'), /^次桃花，/);
  assert.match(starTextOf('貪狼'), /慾望/);
  assert.equal(starTextOf('不存在的星'), '');
});

test('命宮主星的白話與主星關鍵字：孩子不寫慾望、長者風範、「感情上」；大人、長輩照原句，長大以後的工作感情照原句', () => {
  for (const name of STARS) {
    const young = zwStar(name, 'ming', 'young');
    assert.doesNotMatch(young, KID_BAD, `孩子 ${name}：${young}`);
    assert.deepEqual(voiceProblems(young), [], young);
    // 學齡前十四顆星都有自己的一句，講給照顧的大人聽
    for (const t of [zwStar(name, 'ming', 'tot'), starKeywords(name, 'tot')]) {
      assert.doesNotMatch(t, KID_BAD, `學齡前 ${name}：${t}`);
      assert.equal(totBad(t), null, `學齡前 ${name}：${t}`);
      assert.deepEqual(voiceProblems(t), [], t);
      assert.ok(![zwStar(name, 'ming', 'young'), starKeywords(name, 'young')].includes(t), `學齡前沒有自己的寫法 ${name}：${t}`);
    }
    assert.equal(zwStar(name, 'ming'), ZIWEI_STARS[name].ming);
    assert.equal(zwStar(name, 'ming', 'old'), ZIWEI_STARS[name].ming);
    // 官祿、夫妻、財帛那幾段講長大以後（綜合解讀標明了；紫微工具孩子的官祿、財帛改用星的一句白話），孩子也照原句
    for (const f of ['career', 'love', 'wealth']) assert.equal(zwStar(name, f, 'young'), ZIWEI_STARS[name][f], `${name} ${f}`);
    assert.doesNotMatch(starKeywords(name, 'young'), KID_BAD, `孩子 ${name}：${starKeywords(name, 'young')}`);
    assert.equal(starKeywords(name), STAR_KEYWORDS[name]);
    assert.equal(starKeywords(name, 'old'), STAR_KEYWORDS[name]);
  }
  assert.deepEqual(STARS.filter((n) => zwStar(n, 'ming', 'young') !== zwStar(n, 'ming')), ['武曲', '貪狼', '天梁']);
  assert.equal(zwStar('不存在的星', 'ming', 'young'), undefined);
});

test('虛構的人重現：小安的老師卡、綜合解讀照孩子講，王小明照大人講', () => {
  // 小安（15 歲）：命宮沒有主星，借對宮的廉貞、貪狼
  const anBirth = { y: 2011, m: 9, d: 9 };
  const an = chart(anBirth, 8, 0, '女');
  const life = lifeAt(anBirth.y, TODAY.y);
  assert.equal(life, 'young');
  const S = ziweiSummary(an, { life });
  assert.deepEqual(S.ming.stars, ['廉貞', '貪狼']);
  assert.equal(S.ming.text, '有原則、精明能幹，能量強烈，情緒起伏也大。多才多藝、交際廣、好奇心強，想要的東西多，也很會玩。');
  // 老師卡（destiny.js drawZiwei 同一套參數）：為什麼引的是命宮那一句
  const jiOf = (list) => { const x = (list || []).find((m) => m.mutagen === '化忌'); return x ? { star: x.star, palace: x.palace } : null; };
  const card = ziweiMaster({
    name: '小安', natalJi: jiOf(S.mutagens), yearJi: S.year ? jiOf(S.year.mutagens) : null, year: TODAY.y, summary: S,
    mingTone: sanFang(an, an.palaces.find((q) => q.name === '命宮')).tone, pattern: mingPatterns(an, { life })[0] || null, birthYear: anBirth.y, life,
  });
  const cardText = JSON.stringify(card);
  assert.match(cardText, /想要的東西多，也很會玩/);
  assert.doesNotMatch(cardText, /[慾欲]望/);
  assert.deepEqual(lintMaster(card, { birthYear: anBirth.y, year: TODAY.y }), []);
  // 綜合解讀：個性（命宮）和人際（遷移）那兩行
  const R = buildReading({ ziwei: an, birth: anBirth, today: TODAY, gender: '女' });
  const zw = (id) => R.areas.find((a) => a.id === id).points.filter((p) => p.system === '紫微').map((p) => p.text).join('');
  assert.match(zw('personality'), /多才多藝、交際廣、好奇心強，想要的東西多，也很會玩。$/);
  assert.match(zw('social'), /遷移有廉貞、貪狼：有原則、好勝、感情濃烈，多才多藝、交際廣、想要的東西多，這些特質會表現在出外、在外面的表現與機運上。/);
  assert.doesNotMatch(zw('personality') + zw('social'), /[慾欲]望/);

  // 王小明（36 歲）：命宮天機、天梁照講長者風範；綜合解讀照大人
  const meBirth = { y: 1990, m: 8, d: 15 };
  const me = chart(meBirth, 6, 20, '男');
  assert.equal(ziweiSummary(me, { life: 'work' }).ming.text, `${ZIWEI_STARS.天機.ming}${ZIWEI_STARS.天梁.ming}`);
  const RM = buildReading({ ziwei: me, birth: meBirth, today: TODAY, gender: '男' });
  assert.match(RM.areas.find((a) => a.id === 'personality').points.find((p) => p.system === '紫微').text, /有長者風範/);
});
