// 「八字命盤」的圖卡：寫名字的放四柱和老師的話；勾匿名的看不出是誰、是哪一天生的。離線可跑，圖卡用假的畫布。
// 為什麼要量「還剩幾天可能」：四柱拿掉了，老師的話還是照命盤講的。全部留著的話，知道是哪一年生的人拿這個 App
// 一天一天排就找得到是哪一天，只查「圖上沒有四柱」看不出這種漏法；圖傳出去就收不回來。
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildBazi, ganzhiTone, yongShen } from '../js/core/bazi.js';
import { geju } from '../js/core/geju.js';
import { lifeAt } from '../js/core/age.js';
import { baziCard, baziCardAnon, baziMaster } from '../js/core/master-texts.js';
import { callOf, youTo } from '../js/core/you-name.js';
import { dominantShishen } from '../js/core/reading.js';
import { DAYMASTER } from '../js/core/reading-texts.js';
import { agreementOf } from '../js/core/ys-methods.js';
import { fakeCanvas } from './helpers/canvas.js';
import { PEOPLE, TZ, crowd } from './helpers/people.js';

globalThis.document = { createElement: fakeCanvas };
const { renderPoster } = await import('../js/ui/poster.js');

const TODAY = { y: 2027, m: 1, d: 2 };
const pillarsOf = (b) => b.pillars.filter(Boolean).map((c) => c.gan + c.zhi);
const baziOf = ({ date, time, gender }) => buildBazi({ date, time, tz: TZ, place: { lat: 25.033, lon: 121.565, label: '臺北市' }, fold: null }, { gender, today: TODAY });
/** 老師卡要的資料（和 js/views/destiny.js 的 drawBazi 同一套） */
function partsOf(b) {
  const list = b.yun ? b.yun.list.map((d) => ({ ...d, tone: ganzhiTone(b, d.ganzhi) })) : null;
  const at = list ? list.findIndex((d) => d.current) : -1;
  const image = DAYMASTER[b.dayMaster.gan].text.split('：')[0].replace(`${b.dayMaster.gan}${b.dayMaster.wx}`, '');
  return { ys: yongShen(b), dm: b.dayMaster, image, life: lifeAt(b.birthYear, TODAY.y), dom: dominantShishen(b), geju: geju(b), dayun: at < 0 ? null : list[at], nextYun: at < 0 ? null : list[at + 1] || null, year: TODAY.y, birthYear: b.birthYear, agree: agreementOf(b), noHour: !b.pillars[3], yunList: list };
}
/** 圖上畫的字，一段接一段（換行不算） */
const shown = (spec) => renderPoster(spec).log.map((t) => t.text).join('').replace(/\s/g, '');
const everyone = [
  ...Object.entries(PEOPLE).map(([name, p]) => ({ name, self: name === '王小明', ...p })),
  ...Array.from({ length: 72 }, (_, k) => ({ ...crowd(k), name: '陳美玲' })),
];

test('寫名字的：出生時間、四柱、日主，還有老師卡外面那幾句都在，每一句都畫得完；看別人不寫「你」', () => {
  for (const p of everyone) {
    const b = baziOf(p);
    const m = baziMaster({ name: p.self ? '你' : p.name, ...partsOf(b) });
    const spec = baziCard(p, b, m);
    const all = shown(spec);
    const label = `${p.name} ${p.date.y}-${p.date.m}-${p.date.d}`;
    for (const t of [`${p.name}的八字`, p.time ? b.clockText : '未填時間', ...pillarsOf(b), `日主${b.dayMaster.gan}${b.dayMaster.wx}`, ...spec.lines]) {
      assert.ok(all.includes(t.replace(/\s/g, '')), `${label}：圖上少了「${t}」`);
    }
    assert.equal(spec.lines.length, 5, `${label}：日主一行、斷語、三句結論`);
    if (!p.self) assert.doesNotMatch(all.replace(/「[^」]*」/g, ''), /你/, label);
  }
});

test('學齡前的孩子：匿名的寫「孩子」，App 主人就是小小孩時寫名字（沒改過名字的寫「孩子」）；收到圖的是大人，都不寫「你」', () => {
  for (let k = 0; k < 40; k += 1) {
    const t = new Date(Date.UTC(2022, 0, 10 + k * 45));
    const p = { self: true, date: { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() }, time: k % 5 ? { h: (k * 7) % 24, mi: 30 } : null, gender: k % 2 ? '男' : '女' };
    const b = baziOf(p);
    const o = partsOf(b);
    const label = `${p.date.y}-${p.date.m}-${p.date.d}`;
    assert.equal(o.life, 'tot', label);
    for (const name of ['小芽', '我']) {
      const me = { ...p, name };
      const spec = baziCard(me, b, baziMaster({ name: callOf(me, o.life), ...o }), o.life);
      for (const l of spec.lines) assert.equal(youTo(l, '＊'), l, `${label} ${name}：${l}`);
    }
    const { lines } = baziCardAnon(o);
    for (const l of lines) assert.equal(youTo(l, '＊'), l, `${label} 匿名：${l}`);
  }
});

test('匿名的：名字、出生時間、四柱、年份、歲數、格局、大運、改選過的取法都看不出來；每一句都畫得完', () => {
  for (const p of everyone) {
    const b = baziOf(p);
    const o = partsOf(b);
    const spec = baziCardAnon(o);
    const all = shown(spec);
    const label = `${p.date.y}-${p.date.m}-${p.date.d}`;
    assert.ok(!all.includes(p.name), label);
    for (const gz of pillarsOf(b)) assert.ok(!all.includes(gz), `${label}：還有「${gz}」`);
    assert.doesNotMatch(all, /\d|特殊|外格|十年|五行缺|五行俱全|扶抑|取法/, label);
    assert.equal(spec.lines.length, 3, `${label}：斷語、日主那一點、怎麼補`);
    for (const l of spec.lines) assert.ok(all.includes(l.replace(/\s/g, '')), `${label}：「${l}」沒畫完`);
    assert.deepEqual(baziCardAnon({ ...o, ys: { ...o.ys, method: 'tiaohou' } }), spec, `${label}：改選過取法的人圖不一樣`);
  }
});

test('匿名的：知道是哪一年生的，拿 App 把整年排一遍也找不到是哪一天（四柱、老師的話全部留著都找得到）', () => {
  const ways = {
    四柱: (b) => pillarsOf(b).join(),
    老師的話全留: (b, o) => { const m = baziMaster(o); return [m.verdict, ...m.points.filter((x) => x.scale === 'natal').map((x) => x.claim)].join(); },
    匿名圖卡: (b, o) => shown(baziCardAnon(o)),
  };
  const days = Object.fromEntries(Object.keys(ways).map((k) => [k, new Map()]));
  const who = [];
  for (let i = 0; i < 365; i += 1) {
    const t = new Date(Date.UTC(1990, 0, 1 + i));
    for (const h of [0, 4, 8, 12, 16, 20]) {
      const b = baziOf({ date: { y: 1990, m: t.getUTCMonth() + 1, d: t.getUTCDate() }, time: { h, mi: 30 }, gender: '男' });
      const o = partsOf(b);
      const keys = {};
      for (const [k, of] of Object.entries(ways)) {
        keys[k] = of(b, o);
        if (!days[k].has(keys[k])) days[k].set(keys[k], new Set());
        days[k].get(keys[k]).add(i);
      }
      who.push(keys);
    }
  }
  /** 每個人：和他同一張圖的有幾天；回傳中位數、只剩一天的佔多少 */
  const left = (k) => {
    const n = who.map((w) => days[k].get(w[k]).size).sort((a, b) => a - b);
    return [n[n.length >> 1], n.filter((x) => x === 1).length / n.length];
  };
  assert.equal(left('四柱')[0], 1, '四柱一查就是哪一天（量法沒有壞）');
  assert.ok(left('老師的話全留')[0] <= 3, `老師的話全留：一半的人剩 ${left('老師的話全留')[0]} 天`);
  const [half, one] = left('匿名圖卡');
  assert.ok(half >= 12, `一半的人剩 ${half} 天`);
  assert.ok(one < 0.01, `${(one * 100).toFixed(1)}% 的人只剩一天`);
});
