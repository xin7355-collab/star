// 綜合解讀健康那一行（紫微疾厄宮的星）講壓力一大時的樣子（第二十六輪）。
// 2026-12-18 用虛構的人重現：小寶（2020/5/5 10:00 男，6 歲）寫「疾厄宮有武曲、貪狼：壓力大時，這些星代表的個性
// （對錢敏感、懂得珍惜、自律負責、守規矩；人緣好、善交際、有魅力、受歡迎）容易反映在身體上」——特質名稱本身有「、」，
// 分不出是幾個特質；王小明（1990/8/15 06:20 男）寫「（穩重踏實、有財運、懂理財）容易反映在身體上」，「有財運」不是壓力下的樣子。
// 掃 240 位虛構的人：210 位分不開、101 位接了不是壓力下的特質；疾厄宮沒有主星、借對宮的 30 位也寫成「疾厄宮有…」。
// 哪幾顆星、哪幾個特質照算，只換講法。離線可跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildReading } from '../js/core/reading.js';
import { buildZiwei } from '../js/core/ziwei.js';
import { lifeAt } from '../js/core/age.js';
import { TAGS, TAG_STRESS, tagStress, tagLabel, ZIWEI_STARS } from '../js/core/reading-texts.js';
import { voiceProblems, jargonIn } from '../scripts/copy-rules.mjs';

const TODAY = { y: 2026, m: 12, d: 18 };
const LIVES = ['tot', 'young', 'work', 'old'];
const mk = (y, m, d, h, mi = 0) => ({ date: { y, m, d }, time: { h, mi }, tz: 'Asia/Taipei', place: { lon: 121.5, lat: 25.04 }, fold: null });
const chart = (I, gender) => buildZiwei(I, { gender, at: TODAY });
const healthOf = (I, gender, z = chart(I, gender)) => buildReading({ ziwei: z, birth: I.date, today: TODAY, gender })
  .areas.find((a) => a.id === 'health').points.find((p) => p.system === '紫微')?.text;
// 「壓力一大就」後面那一串：每一項都要是一整句（不是半個特質名稱）
const itemsOf = (t) => (String(t).match(/壓力一大就(.*)，累積下來容易反映在身體上，記得適度放鬆。$/) || [])[1]?.split('、') || [];

test('壓力一大時的樣子：十三個特質都有一句，句子本身不帶「、」，過口吻檢查、不用術語；孩子的財運不講為錢操心', () => {
  assert.deepEqual(Object.keys(TAG_STRESS).sort(), Object.keys(TAGS).sort());
  for (const life of LIVES) {
    const all = Object.keys(TAGS).map((t) => tagStress(t, life));
    assert.equal(new Set(all).size, all.length, `${life}：每個特質一句，不重複`);
    for (const s of all) {
      assert.ok(s && !/[、，。；]/.test(s), `${life}：${s}`);
      assert.deepEqual(voiceProblems(s), [], s);
      assert.deepEqual(jargonIn(s), [], s);
    }
  }
  assert.equal(tagStress('wealth', 'young'), '把得失看得太重');
  assert.equal(tagStress('wealth', 'old'), '為錢操心');
  assert.equal(tagStress('lead'), '一肩扛下所有事');
});

test('健康那一行：虛構的人講壓力一大時的樣子，不再列特質名稱；兩顆星同一個特質只講一次', () => {
  const tail = '，累積下來容易反映在身體上，記得適度放鬆。';
  assert.equal(healthOf(mk(1990, 8, 15, 6, 20), '男'), `疾厄宮有天府：壓力一大就硬撐不喊累、為錢操心${tail}`);
  assert.equal(healthOf(mk(2020, 5, 5, 10), '男'), `疾厄宮有武曲、貪狼：壓力一大就把得失看得太重、繃得太緊、不好意思拒絕別人、在意別人的眼光${tail}`);
  assert.equal(healthOf(mk(1950, 5, 19, 9), '男'), `疾厄宮有太陽、巨門：壓力一大就一肩扛下所有事、不好意思拒絕別人、腦子停不下來${tail}`);
  assert.equal(healthOf(mk(1962, 11, 20, 9), '女'), `疾厄宮有紫微、破軍：壓力一大就一肩扛下所有事、作息不規律、有事不找人商量${tail}`);
  const NINE = [[mk(1990, 8, 15, 6, 20), '男'], [mk(1962, 11, 20, 9), '女'], [mk(2020, 5, 5, 10), '男'], [mk(2011, 9, 9, 8), '女'], [mk(1945, 2, 2, 7), '女'],
    [mk(2016, 3, 3, 9), '女'], [mk(1953, 10, 15, 9), '女'], [mk(1948, 6, 6, 14), '男'], [mk(1950, 5, 19, 9), '男']];
  for (const [I, g] of NINE) {
    const t = healthOf(I, g);
    const life = lifeAt(I.date.y, TODAY.y);
    for (const tag of Object.keys(TAGS)) assert.ok(!t.includes(tagLabel(tag, life)), `不列特質名稱「${tagLabel(tag, life)}」：${t}`);
    assert.ok(itemsOf(t).length > 0, t);
  }
});

test('健康那一行：隨機的虛構的人（孩子、大人、長輩），「壓力一大就」後面每一項都是一整句、不重複，和疾厄宮的星對得上；孩子不寫為錢操心', () => {
  let seed = 20261226;
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const seen = new Set();
  for (const [a, b] of [[2010, 2020], [1970, 2000], [1936, 1966]]) {
    for (let i = 0; i < 25; i++) {
      const y = a + Math.floor(rnd() * (b - a + 1));
      const I = mk(y, 1 + Math.floor(rnd() * 12), 1 + Math.floor(rnd() * 28), Math.floor(rnd() * 24));
      const g = rnd() < 0.5 ? '男' : '女';
      const z = chart(I, g);
      const t = healthOf(I, g, z);
      const life = lifeAt(y, TODAY.y);
      seen.add(life);
      // 疾厄宮（或借來的對宮）的主星，各自的特質去掉重複，就是要講的那幾句
      const pal = z.palaces.find((p) => p.name === '疾厄');
      const stars = pal.major.length ? pal.major : z.palaces.find((q) => q.index === (pal.index + 6) % 12).major;
      const want = [...new Set(stars.flatMap((s) => ZIWEI_STARS[s.name].tags))].map((tag) => tagStress(tag, life));
      assert.deepEqual(itemsOf(t), want, t);
      if (life === 'young') assert.ok(!t.includes('為錢操心'), t);
    }
  }
  assert.deepEqual([...seen].sort(), ['old', 'work', 'young']);
});

test('疾厄宮沒有主星時標「無主星，借對宮」，列的是對宮的星（以前寫成疾厄宮自己有）', () => {
  let borrowed = 0;
  let own = 0;
  for (let h = 0; h < 24; h += 2) {
    for (const [y, m, d] of [[1990, 8, 15], [1962, 11, 20], [1975, 3, 8], [2005, 12, 1]]) {
      const z = chart(mk(y, m, d, h), '女');
      const pal = z.palaces.find((p) => p.name === '疾厄');
      const t = healthOf(mk(y, m, d, h), '女', z);
      if (pal.major.length) {
        own++;
        assert.ok(t.startsWith(`疾厄宮有${pal.major.map((s) => s.name).join('、')}：`), t);
      } else {
        const opp = z.palaces.find((q) => q.index === (pal.index + 6) % 12);
        borrowed++;
        assert.ok(t.startsWith(`疾厄宮（無主星，借對宮）有${opp.major.map((s) => s.name).join('、')}：`), t);
      }
    }
  }
  // 兩種都要真的碰到，這條才有測到東西
  assert.ok(borrowed > 0 && own > 0, `借對宮 ${borrowed}、自己有 ${own}`);
});
