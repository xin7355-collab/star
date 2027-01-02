// 四柱、農曆、節氣的時刻和另一套曆法程式比（2026-12-22）：所有命理的判斷都從這裡開始，這裡錯一天，後面全錯。
// 樣本在 tests/fixtures/calendar-sxtwl.csv，用 sxtwl 2.0.7（壽星天文曆的 C++ 版）產生；App 用的是 lunar-typescript，兩套程式各自寫的。
// 以前的測試是拿 App 自己的函式庫互相比，函式庫升級算錯時兩邊會一起錯。整份 1900～2100 年逐日 73,414 天比過，四柱 0 錯；
// 這裡留每年三天：立春前一天、後一天（換年、換月的地方最容易錯），加一個每年往後挪的日子。離線可跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Solar } from '../vendor/lunar.js';
import { buildBazi, yearGanZhi, liChunYear } from '../js/core/bazi.js';

const [DAYS, TERMS] = readFileSync(new URL('./fixtures/calendar-sxtwl.csv', import.meta.url), 'utf8').split('# 節').map((t) => t.split('\n').filter((l) => /^\S+,\S/.test(l) && !l.startsWith('#')).map((l) => l.split(',')));
const TODAY = { y: 2026, m: 12, d: 22 };
const dateOf = (t) => { const [y, m, d] = t.split('-').map(Number); return { y, m, d }; };

test('四柱：1900～2100 年 597 天（每年立春前後各一天，加一個每年往後挪的日子），上午 10 點，四根柱子和外部曆法一字不差', () => {
  assert.equal(DAYS.length, 597);
  const seen = new Set();
  for (const [day, , pillars] of DAYS) {
    const date = dateOf(day);
    const b = buildBazi({ date, time: { h: 10, mi: 0 }, tz: 'Asia/Taipei', place: null, fold: null }, { gender: '男', sect: 1, solarTime: false, today: TODAY });
    assert.ok(b.ok, day);
    assert.equal(b.pillars.map((p) => p.gan + p.zhi).join(' '), pillars, day);
    assert.equal(yearGanZhi(liChunYear(date)), pillars.slice(0, 2), `${day} 的流年`);
    seen.add(date.m);
  }
  assert.equal(seen.size, 12, '十二個月都有');
});

test('農曆：同一批日子，年、月、日和閏月都和外部曆法一樣', () => {
  let leap = 0;
  for (const [day, lunar] of DAYS) {
    const { y, m, d } = dateOf(day);
    const L = Solar.fromYmd(y, m, d).getLunar();
    assert.equal(`${L.getYear()}/${L.getMonth()}/${L.getDay()}`, lunar, day);
    if (lunar.includes('/-')) leap += 1;
  }
  assert.ok(leap >= 3, `只有 ${leap} 天落在閏月`);
});

test('屬什麼生肖：同一批日子，照過年換的和外部曆法的農曆年一樣、照立春換的和外部曆法的年柱一樣；兩種不同的才有註記', () => {
  const ANIMALS = '鼠牛虎兔龍蛇馬羊猴雞狗豬';
  const ofYear = (y) => ANIMALS[(((y - 4) % 12) + 12) % 12];
  const gap = { '立春後、過年前出生': 0, '過年後、立春前出生': 0 };
  for (const [day, lunar, pillars] of DAYS) {
    const at = (animalYear) => buildBazi({ date: dateOf(day), time: { h: 10, mi: 0 }, tz: 'Asia/Taipei', place: null, fold: null, animalYear }).zodiac;
    const folk = ofYear(Number(lunar.split('/')[0]));
    const solar = ANIMALS['子丑寅卯辰巳午未申酉戌亥'.indexOf(pillars[1])];
    // 沒帶設定（舊的備份、測試）照過年，和 -90 以前一樣
    for (const [rule, mine, way, other] of [[undefined, folk, '立春', solar], ['normal', folk, '立春', solar], ['exact', solar, '過年', folk]]) {
      const z = at(rule);
      assert.equal(z.name, mine, `${day}・${rule}`);
      assert.equal(ANIMALS[z.index], z.name);
      if (folk === solar) assert.deepEqual([z.alt, z.note], ['', ''], day);
      else {
        // 年柱已經是下一個生肖，是立春在過年前面的那種年；農曆年先換的，是過年在立春前面
        const when = ofYear(Number(lunar.split('/')[0]) + 1) === solar ? '立春後、過年前出生' : '過年後、立春前出生';
        assert.deepEqual([z.alt, z.note], [`照${way}算屬${other}`, `${when}，照${way}算屬${other}`], `${day}・${rule}`);
        gap[when] += 1;
      }
    }
  }
  assert.ok(Object.values(gap).every((n) => n >= 90), `兩種夾法都要驗到：${JSON.stringify(gap)}`);
});

test('節氣：2020～2040 年換月的 252 個節，交接的時刻和外部曆法差不到一分鐘', () => {
  assert.equal(TERMS.length, 252);
  const simp = { 驚蟄: '惊蛰', 芒種: '芒种' };
  let worst = 0;
  for (const [name, at] of TERMS) {
    const year = Number(at.slice(0, 4));
    const s = Solar.fromYmd(year, 7, 1).getLunar().getJieQiTable()[simp[name] || name];
    assert.equal(s.getYear(), year, `${at} ${name}`);
    const gap = Math.abs(Date.parse(`${s.toYmdHms().replace(' ', 'T')}Z`) - Date.parse(`${at.replace(' ', 'T')}Z`)) / 1000;
    assert.ok(gap <= 60, `${at} ${name}差 ${gap} 秒`);
    worst = Math.max(worst, gap);
  }
  assert.ok(worst > 0, '兩套各自算的，不會剛好每一個都同一秒');
});
