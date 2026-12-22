// 開運佈置其他地方也照那一年的五黃、二黑、太歲、歲破講（第五十七輪）。
// 2026-12-19 用虛構的生日重現（都是 6/15 10:00 出生的男性）：1979 年生是震卦，生氣方在「南」，
// 佈置重點寫「辦公桌面向南」、辦公座位寫「面向你的生氣方「南」最好」，可是 2026 年「南」是太歲，
// 同一頁的飛星卡寫「座位不要面向太歲」。1978 年生（巽卦）寫「其次是天醫「南」」；王小明（坎卦）寫「其次是…延年「南」」。
// 飛星卡逐星的建議照樣叫人擺東西：2026 年「北・六白：可以擺金屬」（北是歲破），2029 年「西・九紫：燈要亮」（西是太歲）。
// 本月：2032 年 3 月「九紫到「西北」，可以加強擺設」，上面才寫西北是五黃。
// 養魚一律寫「最好在你的生氣方或今年一白、九紫的方位」：小寶（虛構，2020/5/5）2032 年生氣方西北是五黃、九紫在北是太歲，1 月也寫「今年」。
// 方位卡（八宅）的吉方碰上五黃、太歲照樣寫「加強：放綠色植物」。
// 根本原因：第五十六輪只把「擺什麼」「財星」兩處接上那一年的煞位，這幾處各自寫死通則。
// 怎麼修：座位「可坐不可向」（《欽定協紀辨方書》：向太歲則身居歲破之地）——生氣、天醫、延年碰上太歲就不叫人面向，
// 常坐的位置照樣可以在那一邊；吉方、吉星、本月九紫、養魚碰上煞就不叫人加強、不擺，養魚寫出實際方位。
// 1 月立春前兩段時間都看（座位、魚缸、擺件一放就過了立春）。測試自己算太歲和飛星，不借用程式裡的那一份。離線可跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildBazi, yongShen } from '../js/core/bazi.js';
import { buildFengshui, fishAdvice, flyingStars, badDirs, personalDirections } from '../js/core/fengshui.js';
import { yearSha as appSha, dirShaNote, lifeDirNote } from '../js/core/year-sha.js';
import { roomsOf } from '../js/core/family.js';
import { baziMaster } from '../js/core/master-texts.js';
import { WX_BOOST } from '../js/core/today-master.js';

const inputOf = (date, time) => ({ date, time, tz: 'Asia/Taipei', place: { lon: 121.5, lat: 25.04 }, fold: null });
const who = (y, m, d, gender, time = { h: 10, mi: 0 }) => ({ date: { y, m, d }, time, gender });
const fsOf = ({ date, time, gender }, today) => buildFengshui({ bazi: buildBazi(inputOf(date, time), { gender, today }), birth: date, gender, today });
const MING = who(1990, 8, 15, '男', { h: 6, mi: 20 }); // 坎卦：生氣東南、天醫東、延年南、伏位北
const ZHEN = who(1979, 6, 15, '男'); // 震卦：生氣南、天醫北、延年東南
const XUN = who(1978, 6, 15, '男'); // 巽卦：生氣北、天醫南、延年東
const QIAN = who(1976, 6, 15, '男'); // 乾卦：生氣西、天醫東北、延年西南、伏位西北
const KUN = who(1971, 6, 15, '男'); // 坤卦：生氣東北、天醫西、延年西北
const BABY = who(2020, 5, 5, '男'); // 兌卦：生氣西北；喜用水，很適合養魚
const BABYN = who(2020, 5, 5, null); // 同一天、沒填性別：沒有八宅
const DEC = { y: 2026, m: 12, d: 19 };
const JAN27 = { y: 2027, m: 1, d: 20 };
const tips = (r) => Object.fromEntries(r.goodStars.map((s) => [s.dir, s.tip]));
const planOf = (r, head) => r.plan.find((t) => t.startsWith(head));

test('2026 年生氣方在太歲（震卦，南）：佈置重點、辦公座位、方位卡不叫人面向南，常坐的位置照樣可以在南邊', () => {
  const r = fsOf(ZHEN, DEC);
  assert.equal(planOf(r, '你的個人財位'), '你的個人財位（生氣方）在「南」，今年也是太歲所在：常坐的位置可以放在屋子的南邊，辦公桌不要面向南。');
  assert.equal(r.desk[0].rule, '你的生氣方「南」今年是太歲所在，座位不要面向南，改面向天醫「北」或延年「東南」。');
  assert.match(r.desk[0].fix, /^至少不要面向絕命「西」；在桌面靠南的那一角放/, '做不到時的辦法照舊');
  assert.deepEqual(r.kuaNow, {
    生氣: { tip: '大門或常待的位置在這裡最好；今年這裡是太歲所在，辦公桌不要面向這裡', boost: '今年這裡有五黃、太歲：只做化解、保持安靜，先不加強' },
    天醫: { boost: '今年這裡有歲破：只做化解、保持安靜，先不加強' },
  });
  // 立春當天起太歲換到西南：一字回到原本的寫法
  const feb = fsOf(ZHEN, { y: 2027, m: 2, d: 4 });
  assert.equal(planOf(feb, '你的個人財位'), '你的個人財位（生氣方）在「南」：辦公桌面向南，或把常坐的位置放在屋子的南邊。');
  assert.equal(feb.desk[0].rule, '面向你的生氣方「南」最好；其次是天醫「北」或延年「東南」。');
  assert.deepEqual(feb.kuaNow, { 天醫: { boost: '今年這裡有五黃：只做化解、保持安靜，先不加強' } });
});

test('天醫、延年在太歲：從「其次是」拿掉、另外講不要面向；沒碰上的人一字不變', () => {
  assert.equal(fsOf(XUN, DEC).desk[0].rule, '面向你的生氣方「北」最好；其次是延年「東」。天醫「南」今年是太歲所在，座位不要面向南。');
  const m = fsOf(MING, DEC);
  assert.equal(m.desk[0].rule, '面向你的生氣方「東南」最好；其次是天醫「東」。延年「南」今年是太歲所在，座位不要面向南。');
  assert.equal(planOf(m, '你的個人財位'), '你的個人財位（生氣方）在「東南」：辦公桌面向東南，或把常坐的位置放在屋子的東南邊。');
  // 延年改講法；伏位的「加強」本來就是保持安靜整齊，不寫「先不加強」
  assert.deepEqual(m.kuaNow, {
    延年: { tip: '適合主臥；今年這裡是太歲所在，約會、談合作時不要面向這裡', boost: '今年這裡有五黃、太歲：只做化解、保持安靜，先不加強' },
    伏位: { boost: '今年這裡有歲破：只做化解、保持安靜' },
  });
  // 2029 年太歲在西：王小明的生氣、天醫、延年都不在西，辦公座位照舊；面向歲破（東）就是坐太歲，可以
  assert.equal(fsOf(MING, { y: 2029, m: 3, d: 1 }).desk[0].rule, '面向你的生氣方「東南」最好；其次是天醫「東」或延年「南」。');
});

test('飛星卡逐星：吉星落在太歲、歲破只保持明亮乾淨；本月九紫落在煞位不叫人加強，沒碰上的照舊', () => {
  const dec = fsOf(MING, DEC);
  assert.equal(tips(dec).北, '今年這裡是歲破所在：保持明亮乾淨就好，不另外擺東西');
  assert.equal(tips(dec).東南, '擺紅色、紫色物品或綠色植物，燈要亮', '九紫在東南沒碰上，照舊');
  assert.equal(planOf(dec, '這個月'), '這個月（12/7–1/4）：五黃飛到「東」，那裡這個月也不要動工；九紫到「西」，可以加強擺設。');
  assert.equal(tips(fsOf(MING, { y: 2029, m: 3, d: 1 })).西, '今年這裡是太歲所在：保持明亮乾淨就好，不另外擺東西');
  const y32 = fsOf(MING, { y: 2032, m: 3, d: 1 });
  assert.equal(tips(y32).南, '今年這裡是歲破所在：保持明亮乾淨就好，不另外擺東西');
  assert.equal(tips(y32).北, '今年這裡是太歲所在：保持明亮乾淨就好，不另外擺東西');
  assert.equal(planOf(y32, '這個月'), '這個月（2/4–3/4）：五黃飛到「西南」，那裡這個月也不要動工；九紫到「西北」，那裡今年有五黃，保持乾淨就好、不加強擺設。');
  // 1 月：這個月（小寒到立春前一天）用立春前那一年的煞位
  assert.equal(planOf(fsOf(KUN, { y: 2034, m: 1, d: 20 }), '這個月'), '這個月（1/5–2/3）：五黃飛到「西」，那裡這個月也不要動工；九紫到「西南」，那裡立春前有歲破，保持乾淨就好、不加強擺設。');
});

test('1 月立春前：太歲只在立春前、只在立春起、前後都在，三種講法；加強也兩段時間都看', () => {
  const z = fsOf(ZHEN, JAN27);
  assert.equal(planOf(z, '你的個人財位'), '你的個人財位（生氣方）在「南」，立春（2/4）前也還是太歲所在：常坐的位置可以放在屋子的南邊，這段時間辦公桌不要面向南；立春起可以面向南。');
  assert.equal(z.desk[0].rule, '你的生氣方「南」立春（2/4）前還是太歲所在，這段時間座位不要面向南，改面向天醫「北」或延年「東南」。');
  assert.deepEqual(z.kuaNow, {
    生氣: { tip: '大門或常待的位置在這裡最好；立春（2/4）前這裡還是太歲所在，辦公桌不要面向這裡', boost: '立春前這裡有五黃、太歲：只做化解、保持安靜；立春起再放綠色植物或木製品加強' },
    天醫: { boost: '立春前這裡有歲破，立春起有五黃：只做化解、保持安靜，先不加強' },
  });
  const q = fsOf(QIAN, JAN27);
  assert.equal(planOf(q, '你的個人財位'), '你的個人財位（生氣方）在「西」：辦公桌面向西，或把常坐的位置放在屋子的西邊。');
  assert.equal(q.desk[0].rule, '面向你的生氣方「西」最好；其次是天醫「東北」。延年「西南」立春（2/4）起是太歲所在，那天起座位不要面向西南。');
  assert.deepEqual(q.kuaNow, {
    生氣: { boost: '立春起這裡有二黑：只做化解、保持安靜，先不加強' },
    天醫: { boost: '立春起這裡有歲破：只做化解、保持安靜，先不加強' },
    延年: { tip: '適合主臥；立春（2/4）起這裡是太歲所在，約會、談合作時不要面向這裡', boost: '立春起這裡有太歲：只做化解、保持安靜，先不加強' },
    伏位: { boost: '立春前這裡有二黑：只做化解、保持安靜' },
  });
  // 2033 丑年、2034 寅年太歲都在東北
  const k = fsOf(KUN, { y: 2034, m: 1, d: 20 });
  assert.equal(planOf(k, '你的個人財位'), '你的個人財位（生氣方）在「東北」，立春前後也都是太歲所在：常坐的位置可以放在屋子的東北邊，辦公桌不要面向東北。');
  assert.equal(k.desk[0].rule, '你的生氣方「東北」立春前後都是太歲所在，座位不要面向東北，改面向天醫「西」或延年「西北」。');
  assert.deepEqual(k.kuaNow, {
    生氣: { tip: '大門或常待的位置在這裡最好；立春前後這裡都是太歲所在，辦公桌不要面向這裡', boost: '立春前這裡有太歲，立春起有五黃、太歲：只做化解、保持安靜，先不加強' },
    天醫: { boost: '立春前這裡有五黃：只做化解、保持安靜；立春起再放陶瓷、石頭擺件加強' },
    伏位: { boost: '立春前後這裡都有歲破：只做化解、保持安靜' },
  });
});

test('養魚放哪裡：寫出實際方位、跳過碰煞的、房子中央不列；1 月看立春起的一白九紫，立春前碰上的寫立春後再放', () => {
  const tail = '不要放臥室、灶台旁、神桌下。';
  assert.equal(fsOf(BABY, DEC).fish.where, `放在客廳或辦公室的明亮處，最好在「東南」（今年九紫的方位）；${tail}今年「西北」（你的生氣方）有二黑，先不放。`);
  assert.equal(fsOf(BABY, { y: 2032, m: 3, d: 1 }).fish.where, `放在客廳或辦公室的明亮處，最好在「西南」（今年一白的方位）；${tail}今年「西北」（你的生氣方）有五黃、「北」（九紫的方位）有太歲，先不放。`);
  // 2027 年九紫入中不列；一白和生氣方同在西北，合併寫
  assert.equal(fsOf(BABY, { y: 2027, m: 3, d: 1 }).fish.where, `放在客廳或辦公室的明亮處，最好在「西北」（你的生氣方、今年一白的方位）；${tail}`);
  // 沒有八宅（沒填性別）、九紫入中、一白在歲破：一個方位都不推，只講通則
  assert.equal(fsOf(BABYN, { y: 2036, m: 3, d: 1 }).fish.where, `放在客廳或辦公室的明亮處；${tail}今年「西北」（一白的方位）有歲破，先不放。`);
  assert.equal(fsOf(ZHEN, JAN27).fish.where, `放在客廳或辦公室的明亮處，最好在「南」（你的生氣方）或「西北」（立春起一白的方位）；${tail}「南」立春前有五黃、太歲，「西北」立春前有二黑，立春後再放。`);
  assert.equal(fsOf(QIAN, JAN27).fish.where, `放在客廳或辦公室的明亮處，最好在「西北」（立春起一白的方位）；${tail}「西北」立春前有二黑，立春後再放。立春起「西」（你的生氣方）有二黑，先不放。`);
  assert.equal(fsOf(KUN, { y: 2034, m: 1, d: 20 }).fish.where, `放在客廳或辦公室的明亮處，最好在「東南」（立春起一白的方位）或「東」（立春起九紫的方位）；${tail}「東南」立春前有二黑，立春後再放。立春起「東北」（你的生氣方）有五黃、太歲，先不放。`);
  // 不建議養魚的照舊；直接呼叫沒給方位時只講通則，不寫「今年」
  assert.equal(fsOf(MING, DEC).fish.where, '避開辦公桌正前方與財位。');
  assert.equal(fishAdvice({ primary: '水', secondary: '金', avoid: [] }).where, `放在客廳或辦公室的明亮處；${tail}`);
});

// ── 性質測試：18 個人（1970–1978 年生，男女各一，八個卦都有）＋沒填性別的人 × 2026–2045 年的 1/20、3/1
const ZHI_DIR = ['北', '東北', '東北', '東', '東南', '東南', '南', '西南', '西南', '西', '西北', '西北']; // 子丑寅卯辰巳午未申酉戌亥
const ORDER = ['中', '西北', '西', '東北', '南', '北', '西南', '東', '東南']; // 洛書飛行順序
function yearSha(y) {
  const zi = (((y - 4) % 12) + 12) % 12;
  const center = (11 - (y % 9)) % 9 || 9;
  const at = (n) => ORDER[(n - center + 9) % 9];
  const taisui = ZHI_DIR[zi];
  return { taisui, at, bad: new Set([at(5), at(2), taisui, ZHI_DIR[(zi + 6) % 12]]) };
}
const dirOf = (t) => (t === '房子中央' ? '中' : t);
const esc = (s) => s.replace(/[()]/g, '\\$&');

test('性質：不叫人面向那段時間的太歲；吉方、吉星、本月九紫、養魚的方位都不叫人在煞位加強或擺放；每種講法都有人走到', () => {
  const people = [];
  for (let y = 1970; y <= 1978; y += 1) for (const g of ['男', '女']) people.push(who(y, 6, 15, g));
  people.push(BABYN);
  const seen = {};
  const hit = (k) => { seen[k] = (seen[k] || 0) + 1; };
  for (const p of people) {
    // 喜用只看出生的盤：每個人排一次盤，日子只換開運佈置的
    const bazi = buildBazi(inputOf(p.date, p.time), { gender: p.gender, today: DEC });
    for (let year = 2026; year <= 2045; year += 1) {
      for (const today of [{ y: year, m: 1, d: 20 }, { y: year, m: 3, d: 1 }]) {
        const r = buildFengshui({ bazi, birth: p.date, gender: p.gender, today });
        const tag = `${p.date.y}${p.gender || '無'}＠${year}-${today.m}-${today.d}`;
        const jan = today.m === 1;
        const s0 = yearSha(jan ? year - 1 : year);
        const s1 = jan ? yearSha(year) : null;
        assert.equal(r.year, jan ? year - 1 : year, tag);
        const taisui = new Set([s0.taisui, ...(s1 ? [s1.taisui] : [])]);
        const sheng = r.personal ? r.personal.stars.find((s) => s.key === '生氣').dir : null;
        if (r.personal) {
          const dir = (k) => r.personal.stars.find((s) => s.key === k).dir;
          const line = planOf(r, '你的個人財位');
          if (taisui.has(sheng)) {
            assert.ok(line.includes(`辦公桌不要面向${sheng}`) && !line.includes(`辦公桌面向${sheng}`), `${tag} ${line}`);
            hit(`plan:${line.match(/也(還是|是|都是)/)[1]}`);
          } else assert.equal(line, `你的個人財位（生氣方）在「${sheng}」：辦公桌面向${sheng}，或把常坐的位置放在屋子的${sheng}邊。`, tag);
          const rule = r.desk[0].rule;
          for (const k of ['生氣', '天醫', '延年']) {
            const d = dir(k);
            const warn = new RegExp(`「${d}」[^「」。]*太歲所在，[^「」。]*座位不要面向${d}`);
            if (taisui.has(d)) {
              assert.match(rule, warn, `${tag} ${k}`);
              assert.equal(rule.split(`「${d}」`).length, 2, `${tag} 太歲的方位不能又出現在建議面向的清單：${rule}`);
              hit(`desk:${k}`);
            } else {
              assert.ok(rule.includes(`「${d}」`) && !new RegExp(`「${d}」[^「」。]*太歲所在`).test(rule), `${tag} ${k}：${rule}`);
            }
          }
          for (const s of r.personal.stars.filter((x) => x.good)) {
            const w = s0.bad.has(s.dir);
            const nw = s1 ? s1.bad.has(s.dir) : false;
            const k = (r.kuaNow || {})[s.key] || {};
            const fu = s.key === '伏位';
            if (nw || (w && !s1)) {
              assert.match(k.boost || '', fu ? /：只做化解、保持安靜$/ : /：只做化解、保持安靜，先不加強$/, `${tag} ${s.key}`);
              hit(s1 ? (w ? 'boost:both' : 'boost:later') : 'boost:year');
            } else if (w) {
              assert.match(k.boost || '', fu ? /^立春前這裡有[^：]+：只做化解、保持安靜$/ : /^立春前這裡有[^：]+：只做化解、保持安靜；立春起再放/, `${tag} ${s.key}`);
              hit('boost:wait');
            } else assert.equal(k.boost, undefined, `${tag} ${s.key}`);
            if ((s.key === '生氣' || s.key === '延年') && taisui.has(s.dir)) assert.match(k.tip || '', /太歲所在，[^，]+不要面向這裡$/, `${tag} ${s.key}`);
            else assert.equal(k.tip, undefined, `${tag} ${s.key}`);
          }
        }
        // 飛星卡的吉星（那一年的飛星；1 月是立春前的）
        for (const s of r.goodStars) {
          if (s0.bad.has(s.dir)) {
            assert.match(s.tip, /^(今年|立春前)這裡是[^：]+所在：保持明亮乾淨就好，不另外擺東西$/, `${tag} ${s.dir}`);
            hit('star');
          } else assert.doesNotMatch(s.tip, /保持明亮乾淨就好，不另外擺東西/, `${tag} ${s.dir}`);
        }
        const [, m9, rest] = planOf(r, '這個月').match(/九紫到「(.+?)」，(.+)。$/);
        if (s0.bad.has(dirOf(m9))) {
          assert.match(rest, /^那裡(今年|立春前)有[^，]+，保持乾淨就好、不加強擺設$/, tag);
          hit('month');
        } else assert.equal(rest, '可以加強擺設', tag);
        // 養魚：1 月看立春起的一白、九紫和煞位；立春前碰上的要寫立春後再放
        if (r.fish && r.fish.fit !== 'no') {
          const fs = s1 || s0;
          const where = r.fish.where;
          const best = ((where.match(/最好在(.+?)；/) || [])[1] || '').match(/「[^」]+」/g) || [];
          const cand = [...new Set([sheng, fs.at(1), fs.at(9)].filter((d) => d && d !== '中'))];
          assert.deepEqual(best.filter((b) => !cand.includes(b.slice(1, -1))), [], `${tag} 多列了方位：${where}`);
          const after = where.split('神桌下。')[1];
          for (const d of cand) {
            if (fs.bad.has(d)) {
              assert.ok(!best.includes(`「${d}」`) && new RegExp(`${jan ? '立春起' : '今年'}.*「${esc(d)}」（[^）]+）有`).test(after) && after.endsWith('，先不放。'), `${tag} ${d}：${where}`);
              hit('fish:skip');
            } else {
              assert.ok(best.includes(`「${d}」`), `${tag} ${d}：${where}`);
              if (s1 && s0.bad.has(d)) {
                assert.match(after, new RegExp(`「${esc(d)}」立春前有[^，。]+(，「[^」]+」立春前有[^，。]+)*，立春後再放。`), `${tag} ${d}`);
                hit('fish:wait');
              }
            }
          }
          if (!best.length) hit('fish:none');
          if (/（你的生氣方、/.test(where)) hit('fish:merge');
        } else if (r.fish) assert.equal(r.fish.where, '避開辦公桌正前方與財位。', tag);
      }
    }
  }
  // 每種講法都要有人走到，不然這個測試只測到一半
  for (const k of ['plan:是', 'plan:還是', 'plan:都是', 'desk:生氣', 'desk:天醫', 'desk:延年', 'boost:year', 'boost:later', 'boost:both', 'boost:wait', 'star', 'month', 'fish:skip', 'fish:wait', 'fish:none', 'fish:merge']) {
    assert.ok(seen[k] > 0, `沒有人走到 ${k}：${JSON.stringify(seen)}`);
  }
});

test('今日用的年煞方位（year-sha.js）和開運佈置同一份：2026、2027 年照表核對，1900–2100 年和飛星圖、上面自己算的一致', () => {
  // 2026 丙午（一白入中）：五黃在南、太歲午在南、二黑在西北、歲破在北
  assert.deepEqual(appSha(2026), { 南: ['五黃', '太歲'], 西北: ['二黑'], 北: ['歲破'] });
  // 2027 丁未（九紫入中）：五黃在北、二黑在西、太歲未在西南、歲破在東北
  assert.deepEqual(appSha(2027), { 北: ['五黃'], 西: ['二黑'], 西南: ['太歲'], 東北: ['歲破'] });
  // 五黃、二黑入中宮的年份寫「中」：喜神、財神都在八方，碰不到
  assert.deepEqual([appSha(2031).中, appSha(2034).中], [['五黃'], ['二黑']]);
  for (let y = 1900; y <= 2100; y += 1) {
    const fs = flyingStars(y);
    const sha = appSha(y);
    assert.deepEqual(badDirs(fs), sha, String(y));
    const mine = yearSha(y);
    assert.deepEqual(new Set(Object.keys(sha)), mine.bad, String(y));
    for (const [dir, list] of Object.entries(sha)) {
      if (list.includes('五黃')) assert.equal(fs.at[dir], 5, `${y} 五黃`);
      if (list.includes('二黑')) assert.equal(fs.at[dir], 2, `${y} 二黑`);
      if (list.includes('太歲')) assert.deepEqual([fs.taisui.dir, mine.taisui], [dir, dir], `${y} 太歲`);
      if (list.includes('歲破')) assert.equal(fs.taisui.breaker, dir, `${y} 歲破`);
    }
    assert.equal(Object.values(sha).flat().length, 4, String(y));
  }
});

test('今天的喜神、財神方位碰到那一年的煞：講清楚長期擺東西照開運佈置（V2 F6）；沒碰到不寫；立春前用上一年的煞、寫「立春前」', () => {
  const at = (dirs, y = 2026, m = 12, d = 22) => dirShaNote(dirs, { y, m, d });
  // 2026 年的煞：南（五黃、太歲）、北（歲破）、西北（二黑）；農民曆的方位寫「正南」，對得上「南」
  assert.equal(at(['西北', '正東']), '西北今年有煞，長期擺東西照命盤的「開運佈置」。');
  assert.equal(at(['正北', '正南']), '正北、正南今年有煞，長期擺東西照命盤的「開運佈置」。');
  assert.equal(at(['正南', '正南']), '正南今年有煞，長期擺東西照命盤的「開運佈置」。');
  assert.equal(at(['東北', '正東']), '');
  // 2027/1/20 立春前還是丙午年的煞；2027/2/4 立春起換成丁未年：西南（太歲）、東北（歲破）、北（五黃）、西（二黑）
  assert.equal(at(['西北', '東北'], 2027, 1, 20), '西北立春前有煞，長期擺東西照命盤的「開運佈置」。');
  assert.equal(at(['西北', '東北'], 2027, 2, 4), '東北今年有煞，長期擺東西照命盤的「開運佈置」。');
});

test('奇門挑別年的日子（V2 F7）：寫那一年的年份，不寫「今年」；同一年照寫「今年」', () => {
  const at = (date, today) => dirShaNote(['南', '西北', '東', '西南'], date, today);
  assert.equal(at({ y: 2026, m: 12, d: 25 }, DEC), '南、西北今年有煞，長期擺東西照命盤的「開運佈置」。');
  assert.equal(at({ y: 2028, m: 3, d: 1 }, DEC), '西南 2028 年有煞，長期擺東西照命盤的「開運佈置」。'); // 2028 戊申：太歲、五黃都在西南
  // 1 月立春前還是上一年的煞：看的那天和今天同一個流年，照寫「立春前」
  assert.equal(at({ y: 2027, m: 1, d: 25 }, JAN27), '南、西北立春前有煞，長期擺東西照命盤的「開運佈置」。');
});

test('家人的房間（V2 F5）：書桌面向哪裡和開運佈置同一個答案；延年、天醫有煞時寫出來、先不搬過去；八個命卦 × 24 年 × 立春前後', () => {
  // 以前不看年份：2026 年震卦寫「書桌面向生氣（南）」，開運佈置叫同一個人「座位不要面向南」；每年都有一個命卦是這樣
  const kuas = new Map();
  for (let y = 1960; y < 2000; y += 1) for (const gender of ['男', '女']) {
    const kua = personalDirections({ y, m: 6, d: 15 }, gender);
    if (!kuas.has(kua.name)) kuas.set(kua.name, { kua, p: who(y, 6, 15, gender) });
  }
  assert.equal(kuas.size, 8);
  const seen = { moved: 0, before: 0, sha: 0, clean: 0 };
  for (const { kua, p } of kuas.values()) {
    const dir = Object.fromEntries(kua.stars.map((s) => [s.key, s.dir]));
    const bazi = buildBazi(inputOf(p.date, p.time), { gender: p.gender, today: DEC });
    for (let year = 2026; year < 2050; year += 1) for (const today of [{ y: year, m: 1, d: 20 }, { y: year, m: 3, d: 1 }]) {
      const tag = `${kua.name}＠${year}-${today.m}`;
      const jan = today.m === 1;
      const s0 = yearSha(jan ? year - 1 : year);
      const s1 = jan ? yearSha(year) : null;
      const desk = buildFengshui({ bazi, birth: p.date, gender: p.gender, today }).desk[0].rule;
      const { text } = roomsOf([{ name: '小美', kua }], today).rooms[0];
      const no = [s0, s1].some((s) => s && s.taisui === dir.生氣);
      // 「不要面向東南」也含「不要面向東」：方位後面要接標點才算同一個
      assert.equal(no, ['，', '。'].some((end) => desk.includes(`座位不要面向${dir.生氣}${end}`)), `${tag} 開運佈置：${desk}`);
      assert.equal(text.includes(`書桌面向生氣（${dir.生氣}）`), !no, `${tag} ${text}`);
      if (no) {
        const to = /書桌改面向(天醫|延年)（(.+?)）/.exec(text);
        assert.equal(to[2], dir[to[1]]);
        assert.ok(desk.includes(`${to[1]}「${to[2]}」`) && s0.taisui !== to[2] && !(s1 && s1.taisui === to[2]), `${tag} 改面向的也不能是太歲：${text}`);
        seen[jan ? 'before' : 'moved'] += 1;
      }
      const hit = [dir.延年, dir.天醫].filter((d) => s0.bad.has(d) || (s1 && s1.bad.has(d)));
      assert.equal(text.includes('先不要搬過去、不要裝修'), hit.length > 0, `${tag} ${text}`);
      // 1 月立春前：立春前、立春起兩段各自有煞的方位都要寫到（只寫一段會讓人以為另一段沒事）
      const said = Object.fromEntries((text.split('。')[1] || '').split('：')[0].split('；').filter(Boolean).map((t) => [t.slice(0, jan ? 3 : 2), t]));
      for (const [when, s] of jan ? [['立春前', s0], ['立春起', s1]] : [['今年', s0]]) {
        for (const d of [dir.延年, dir.天醫]) assert.equal(!!said[when] && [...said[when].matchAll(/(東南|東北|西南|西北|東|南|西|北)有/g)].some((x) => x[1] === d), s.bad.has(d), `${tag} ${when}${d}：${text}`);
      }
      seen[hit.length ? 'sha' : 'clean'] += 1;
    }
  }
  for (const [k, n] of Object.entries(seen)) assert.ok(n > 5, `${k} 只測到 ${n} 次`);
});

test('八字補運的有利方位（V2 X5）：碰到這一年的煞，書桌、找工作那一句後面補提醒，和開運佈置、解惑同一張煞位表；沒碰到一字不變', () => {
  // 以前：王小明（喜火）2026 年看到「書桌、床頭朝南方；出差、找工作優先往南方」，同一年開運佈置寫南方是五黃、太歲
  const ys = yongShen(buildBazi(inputOf(MING.date, MING.time), { gender: '男', today: DEC }));
  const step = (today) => baziMaster({ ys, dirNote: (d) => lifeDirNote(d, today) }).remedies[0].steps[1];
  assert.equal(step(DEC), '方位：書桌、床頭朝南方；出差、找工作優先往南方。今年南方有煞：先不要特地往那邊，座位也不要面向南方；擺設照命盤的「開運佈置」。');
  assert.equal(step(JAN27), '方位：書桌、床頭朝南方；出差、找工作優先往南方。立春前南方有煞：先不要特地往那邊，座位也不要面向南方；擺設照命盤的「開運佈置」。');
  assert.equal(step({ y: 2027, m: 3, d: 1 }), '方位：書桌、床頭朝南方；出差、找工作優先往南方。');
  // 立春前後都有煞（北：2026 年歲破、2027 年五黃）：不能只寫立春起
  assert.equal(lifeDirNote('北方', JAN27), '立春前後北方都有煞：先不要特地往那邊；擺設照命盤的「開運佈置」。');
  assert.equal(lifeDirNote('中央、東北、西南', JAN27), '立春起東北方、西南方有煞：先不要特地往那邊，座位也不要面向西南方；擺設照命盤的「開運佈置」。');
  assert.equal(baziMaster({ ys }).remedies[0].steps[1], '方位：書桌、床頭朝南方；出差、找工作優先往南方。');
  const seen = { sha: 0, face: 0, none: 0 };
  for (const { dir } of Object.values(WX_BOOST)) for (let year = 2026; year < 2062; year += 1) for (const today of [{ y: year, m: 1, d: 20 }, { y: year, m: 3, d: 1 }]) {
    const jan = today.m === 1;
    const s0 = yearSha(jan ? year - 1 : year);
    const s1 = jan ? yearSha(year) : null;
    const list = dir.split('、').filter((d) => d !== '中央').map((d) => d.replace('方', ''));
    const hit = list.filter((d) => s0.bad.has(d) || (s1 && s1.bad.has(d)));
    const t = lifeDirNote(dir, today);
    assert.equal(!!t, hit.length > 0, `${dir}＠${year}-${today.m}：${t}`);
    if (!t) { seen.none += 1; continue; }
    const [head, rest] = t.split('有煞：');
    const [a, b] = !jan ? [head, null] : head.startsWith('立春前後') ? [head, head] : [head.split('立春起')[0], head.split('立春起')[1] || ''];
    for (const d of list) {
      assert.equal(a.includes(`${d}方`), s0.bad.has(d), `${dir}＠${year}-${today.m}：${t}`);
      if (jan) assert.equal(b.includes(`${d}方`), s1.bad.has(d), `${dir}＠${year}-${today.m}：${t}`);
    }
    const face = list.filter((d) => s0.taisui === d || (s1 && s1.taisui === d));
    assert.equal(rest.includes('座位也不要面向'), face.length > 0, t);
    for (const d of face) assert.ok(rest.includes(`${d}方`), t);
    assert.ok(!t.includes('中央'), t);
    seen[face.length ? 'face' : 'sha'] += 1;
  }
  for (const [k, n] of Object.entries(seen)) assert.ok(n > 20, `${k} 只測到 ${n} 次`);
});
