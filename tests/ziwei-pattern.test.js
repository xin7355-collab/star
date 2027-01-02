// 紫微：雙主星組合、三方四正、命宮格局。真實命盤驗證接得上 buildZiwei，手排的盤逐條檢查格局條件。離線可跑。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildZiwei } from '../js/core/ziwei.js';
import { PAIR_TEXT, PAIR_TEXT_LIFE, pairText, sanFang, decadeSanFang, mingPatterns, minorText } from '../js/core/ziwei-pattern.js';
import { lifeAt } from '../js/core/age.js';
import { voiceProblems } from '../scripts/copy-rules.mjs';
import { totBad } from './helpers/tot.js';

const ZW = buildZiwei({ date: { y: 1990, m: 8, d: 15 }, time: { h: 6, mi: 20 }, tz: 'Asia/Taipei', place: { lat: 25.04, lon: 121.5 } }, { gender: '男', at: { y: 2026, m: 11, d: 24 } });
const palace = (z, name) => z.palaces.find((p) => p.name === name);

// 手排命盤：命宮放在某個地支，其他宮名依逆時針排；spec 是 地支 → { major, minor, mut }
const ZHI = '寅卯辰巳午未申酉戌亥子丑'; // iztro 的宮位序號從寅開始
const NAMES = ['命宮', '兄弟', '夫妻', '子女', '財帛', '疾厄', '遷移', '僕役', '官祿', '田宅', '福德', '父母'];
function fakeZ(mingBranch, spec) {
  const mi = ZHI.indexOf(mingBranch);
  const palaces = [...ZHI].map((branch, index) => {
    const sp = spec[branch] || {};
    const star = (name) => ({ name, brightness: '', mutagen: (sp.mut || {})[name] || '' });
    return { index, branch, name: NAMES[(mi - index + 12) % 12], major: (sp.major || []).map(star), minor: (sp.minor || []).map(star) };
  });
  return { ok: true, palaces };
}
const names = (z) => mingPatterns(z).map((p) => p.name);

test('雙主星：24 種同宮組合都有文案，真實命盤裡每個雙星宮都查得到', () => {
  assert.equal(Object.keys(PAIR_TEXT).length, 24);
  assert.match(pairText([{ name: '天梁' }, { name: '天機' }]), /^「機梁同宮」/); // 順序顛倒也查得到
  assert.equal(pairText([{ name: '紫微' }]), null);
  for (let y = 1970; y <= 2000; y += 6) {
    for (let m = 1; m <= 12; m += 1) {
      for (const h of [1, 7, 13, 19]) {
        const z = buildZiwei({ date: { y, m, d: 10 }, time: { h, mi: 0 }, tz: 'Asia/Taipei', place: null }, { gender: m % 2 ? '男' : '女' });
        for (const p of z.palaces.filter((q) => q.major.length === 2)) assert.ok(pairText(p.major), p.major.map((s) => s.name).join(''));
      }
    }
  }
});

// 第二十輪（2026-12-18）：12 宮放大說明的雙星組合照年紀和宮位講。
// 孩子看不寫工作、行業、賺錢、理財、感情誘惑、桃花、白手起家、慾望（第二十一輪，和星的白話同一條線）；
// 長輩看不寫工作、行業、賺錢、中年以後才發、桃花
const KID_BAD = /適合|工作|行業|賺錢|理財|錢財|財運|中年|桃花|誘惑|白手起家|經營|顧問|長者風範|公職|業務|事業|享樂|[慾欲]望/;
const OLD_BAD = /適合|工作|行業|賺錢|中年以後才發|年輕時先|桃花|誘惑|事業|公職|業務/;
const FIT_PALACES = ['命宮', '官祿', '財帛'];
const nameOf = (t) => t.match(/^「.+?同宮」：/)[0];

test('雙星組合照年紀與宮位講：上班年紀只在命宮、官祿、財帛寫「適合……」；孩子、長輩每一宮都不寫工作、賺錢、桃花；組合名稱不變、口吻檢查照過（第二十輪）', () => {
  // 「適合……」那句都是「，適合…；」的寫法：16 種有，拿掉後一句都不剩
  assert.equal(Object.values(PAIR_TEXT).filter((t) => t.includes('適合')).length, 16);
  assert.equal(pairText([{ name: '紫微' }, { name: '太陽' }], { life: 'young', palace: '官祿' }), null, '不會同宮的兩顆星沒有組合');
  for (const life of Object.keys(PAIR_TEXT_LIFE)) {
    for (const key of Object.keys(PAIR_TEXT_LIFE[life])) assert.ok(PAIR_TEXT[key], `${life} ${key} 要是 24 種之一`);
  }
  for (const [key, full] of Object.entries(PAIR_TEXT)) {
    const major = [key.slice(0, 2), key.slice(2)].map((name) => ({ name }));
    assert.equal(pairText(major), full, `${key}：沒給年紀和宮位照原本（命宮、上班年紀）`);
    for (const palace of NAMES) {
      const work = pairText(major, { life: 'work', palace });
      const young = pairText(major, { life: 'young', palace });
      const old = pairText(major, { life: 'old', palace });
      if (FIT_PALACES.includes(palace)) assert.equal(work, full, `${key} ${palace}：上班年紀照原本`);
      else {
        assert.doesNotMatch(work, /適合/, `${key} ${palace}：${work}`);
        if (!full.includes('適合')) assert.equal(work, full, `${key} ${palace}：沒有「適合」的照原本`);
      }
      assert.doesNotMatch(young, KID_BAD, `孩子 ${key} ${palace}：${young}`);
      assert.doesNotMatch(old, OLD_BAD, `長輩 ${key} ${palace}：${old}`);
      for (const t of [work, young, old]) {
        assert.equal(nameOf(t), nameOf(full), `${key}：組合名稱不變`);
        assert.match(t, /。$/, t);
        assert.doesNotMatch(t, /，；|；；|^「.+?同宮」：；/, `拿掉一句後標點接得上：${t}`);
        assert.deepEqual(voiceProblems(t), [], t);
      }
    }
  }
});

test('雙星組合看虛構的人（第二十輪重現）：小寶、小安、阿嬤、媽媽換講法，王小明的命宮、官祿、財帛一字不變、其他宮拿掉「適合……」', () => {
  const TODAY = { y: 2026, m: 12, d: 18 };
  const at = (date, h, mi, gender) => {
    const z = buildZiwei({ date, time: { h, mi }, tz: 'Asia/Taipei', place: null }, { gender, at: TODAY });
    const life = lifeAt(date.y, TODAY.y);
    return (name) => {
      const p = palace(z, name);
      const opp = z.palaces.find((q) => q.index === (p.index + 6) % 12);
      return pairText(p.major.length ? p.major : opp.major, { life, palace: name });
    };
  };
  const bao = at({ y: 2020, m: 5, d: 5 }, 10, 0, '男'); // 6 歲
  assert.equal(bao('命宮'), '「同陰同宮」：溫柔體貼、重感情與生活品味，人緣好；依賴心與惰性要靠目標克服。'); // 以前「適合服務、藝術、照顧人的工作」
  assert.equal(bao('官祿'), '「機梁同宮」：善謀略、愛講道理，像個小軍師，很會出主意；要避免紙上談兵、管太多閒事。'); // 以前「適合策劃、教育、宗教哲學」
  assert.match(bao('父母'), /屬於大器晚成；現在先打好基礎、累積實力。$/); // 以前「敢賺錢…中年以後才發」
  const an = at({ y: 2011, m: 9, d: 9 }, 8, 0, '女'); // 15 歲
  assert.equal(an('命宮'), '「廉貪同宮」：兩顆人緣星同宮，魅力十足、多才多藝、很會交朋友；玩樂和想要的東西都要有節制。'); // 以前「兩顆桃花星…感情與慾望要有分寸」
  assert.match(an('夫妻'), /零用錢來得快也去得快/); // 以前「錢財起伏大」
  const ama = at({ y: 1945, m: 2, d: 2 }, 7, 0, '女'); // 81 歲
  assert.equal(ama('命宮'), '「陽梁同宮」：正直熱心、有長者風範，重名聲；容易熱心過頭、愛說教。'); // 以前「適合公職、醫療、教育」
  assert.equal(ama('官祿'), '「同巨同宮」：外表隨和、內心多慮，敏感容易擔心；擔心要說出來，不要悶在心裡。'); // 以前「適合需要細心與口才的工作」
  const mom = at({ y: 1962, m: 11, d: 20 }, 9, 0, '女'); // 64 歲
  assert.equal(mom('兄弟'), '「廉貪同宮」：兩顆人緣星同宮，魅力十足、多才多藝、交際廣；享樂和慾望要有分寸。');
  assert.doesNotMatch(mom('田宅'), /適合/); // 以前「適合需要魄力與技術的工作」
  const me = at({ y: 1990, m: 8, d: 15 }, 6, 20, '男'); // 36 歲
  assert.equal(me('命宮'), PAIR_TEXT.天機天梁);
  assert.equal(me('官祿'), PAIR_TEXT.太陽巨門);
  assert.equal(me('財帛'), PAIR_TEXT.天同太陰);
  assert.equal(me('夫妻'), '「陽巨同宮」：表達力與說服力出色；巨門的是非由太陽照亮，坦白比辯解有效。'); // 以前「適合以口為業」接「表現在感情與婚姻上」
});

test('三方四正：本宮、對宮、兩個三合宮；空宮借對宮主星，四化與吉煞只算真正所在的宮', () => {
  // 1990-08-15 06:20 男：命宮在辰（天機天梁），對宮戌遷移空宮、三合申官祿空宮、子財帛（天同化忌、太陰化科）
  const sf = sanFang(ZW, palace(ZW, '命宮'));
  assert.deepEqual(sf.list.map((x) => [x.role, x.palace.name]), [['本宮', '命宮'], ['對宮', '遷移'], ['三合', '官祿'], ['三合', '財帛']]);
  assert.deepEqual(sf.list[1].stars.map((s) => s.name), ['天機', '天梁']); // 遷移空宮借命宮
  assert.equal(sf.list[1].borrowed, true);
  assert.deepEqual(sf.mutagens.map((m) => `${m.star}${m.mutagen}${m.palace}`), ['天同化忌財帛', '太陰化科財帛']);
  assert.deepEqual(sf.lucky.map((x) => x.star), ['祿存']);
  assert.deepEqual(sf.sha.map((x) => x.star).sort(), ['地空', '火星'].sort());
  // 吉 1 − 煞 2 + 化科 1 − 化忌 2 = −2 → 凶多於吉
  assert.deepEqual([sf.score, sf.tone], [-2, 'bad']);
  assert.match(sf.text, /凶多於吉/);
});

test('輔星、煞星的白話（V2 B8）：盤上會出現的 14 顆都有一句；孩子不講主管、進帳，長輩不講主管、零用錢；沒收錄的回空字串', () => {
  // 以真的盤為準：一年裡每個月排一張，盤上的輔星、煞星名稱收齊就是 14 顆，一顆都不能沒有字
  const seen = new Set();
  for (let m = 1; m <= 12; m += 1) {
    const z = buildZiwei({ date: { y: 1970 + m, m, d: 9 }, time: { h: (m * 2) % 24, mi: 10 }, tz: 'Asia/Taipei', place: { lat: 25.04, lon: 121.5 } }, { gender: '女', at: { y: 2026, m: 12, d: 18 } });
    for (const p of z.palaces) for (const s of p.minor) seen.add(s.name);
  }
  assert.equal(seen.size, 14, [...seen].join('、'));
  for (const name of seen) {
    for (const life of ['work', 'tot', 'young', 'old']) {
      const t = minorText(name, life);
      assert.ok(t.length >= 6 && t.length <= 24, `${name} ${life}：${t}`);
      assert.deepEqual(voiceProblems(t), [], `${name} ${life}`);
      if (life === 'tot') assert.equal(totBad(t), null, `學齡前 ${name}：${t}`);
    }
    assert.doesNotMatch(minorText(name, 'young'), /主管|進帳|損失/, name);
    assert.doesNotMatch(minorText(name, 'old'), /主管|零用錢/, name);
  }
  assert.equal(minorText('天魁'), '長輩、主管肯公開拉你一把');
  assert.equal(minorText('天魁', 'young'), '老師、長輩看得見，肯教你');
  // 沒分年紀的星，每個年紀同一句；沒收錄的、物件本來就有的名稱都不能冒出東西
  assert.equal(minorText('陀羅', 'old'), minorText('陀羅'));
  assert.deepEqual([minorText('天空'), minorText('constructor')], ['', '']);
});

test('命宮格局：真實命盤是機月同梁、祿馬交馳、祿逢空劫', () => {
  assert.deepEqual(names(ZW), ['機月同梁', '祿馬交馳', '祿逢空劫']);
  for (const p of mingPatterns(ZW)) assert.ok(p.text.length > 15 && ['good', 'bad', 'mixed'].includes(p.tone));
});

test('命宮格局：手排的盤逐條檢查條件', () => {
  // 明珠出海：命宮在未無主星，太陽在卯、太陰在亥從三合照入
  const mz = fakeZ('未', { 卯: { major: ['太陽', '天梁'] }, 亥: { major: ['太陰'] }, 丑: { major: ['天同'] } });
  assert.ok(names(mz).includes('明珠出海'));
  assert.ok(names(mz).includes('命無正曜'));
  // 君臣慶會：紫微坐午、左輔右弼在三合的寅、戌
  assert.ok(names(fakeZ('午', { 午: { major: ['紫微'] }, 寅: { minor: ['左輔'] }, 戌: { minor: ['右弼'] } })).includes('君臣慶會'));
  // 左右夾命、空劫夾命（兩側宮位）；只有一邊不算
  assert.deepEqual(names(fakeZ('子', { 子: { major: ['天同', '太陰'] }, 亥: { minor: ['左輔', '地空'] }, 丑: { minor: ['右弼', '地劫'] } })), ['左右夾命', '空劫夾命']);
  assert.deepEqual(names(fakeZ('子', { 子: { major: ['天同', '太陰'] }, 亥: { minor: ['左輔'] } })), []);
  // 羊陀夾忌：命宮有祿存（擎羊、陀羅必在兩側）又有化忌
  assert.ok(names(fakeZ('辰', { 辰: { major: ['廉貞'], minor: ['祿存'], mut: { 廉貞: '化忌' } } })).includes('羊陀夾忌'));
  // 石中隱玉：巨門在子午坐命要見祿權科；沒有就不算
  assert.ok(names(fakeZ('子', { 子: { major: ['巨門'], mut: { 巨門: '化權' } } })).includes('石中隱玉'));
  assert.ok(!names(fakeZ('子', { 子: { major: ['巨門'] } })).includes('石中隱玉'));
  // 府相朝垣：命宮不坐府相，天府、天相都在三方
  assert.ok(names(fakeZ('子', { 子: { major: ['天同'] }, 辰: { major: ['天府'] }, 申: { major: ['天相'] } })).includes('府相朝垣'));
  // 三奇嘉會：祿權科都在三方四正
  assert.ok(names(fakeZ('寅', { 寅: { major: ['武曲'], mut: { 武曲: '化祿' } }, 申: { major: ['天府'], mut: { 天府: '化權' } }, 午: { minor: ['文昌'], mut: { 文昌: '化科' } } })).includes('三奇嘉會'));
  // 殺破狼：命宮坐七殺
  assert.ok(names(fakeZ('寅', { 寅: { major: ['七殺'] } })).includes('殺破狼'));
});

test('審查修正：借來的星不算殺破狼、巨門化忌不是石中隱玉、雙祿同在命宮叫守命、三合宮不借星', () => {
  // 命宮在未空宮、借遷移（丑）的貪狼：七殺破軍不在命宮三方，這時三方是府相 → 只有命無正曜、府相朝垣
  assert.deepEqual(names(fakeZ('未', { 丑: { major: ['貪狼'] }, 卯: { major: ['天府'] }, 亥: { major: ['天相'] } })), ['命無正曜', '府相朝垣']);
  // 巨門化忌與祿存同在午宮坐命：是羊陀夾忌，不能同時說石中隱玉
  const ji = names(fakeZ('午', { 午: { major: ['巨門'], minor: ['祿存'], mut: { 巨門: '化忌' } } }));
  assert.ok(ji.includes('羊陀夾忌') && !ji.includes('石中隱玉'));
  // 祿存、化祿同在命宮
  assert.ok(names(fakeZ('寅', { 寅: { major: ['武曲'], minor: ['祿存'], mut: { 武曲: '化祿' } } })).includes('雙祿守命'));
  // 三合宮是空宮時不借對宮的星：天同太陰在午（不在辰的三方四正），不能湊成機月同梁
  assert.deepEqual(names(fakeZ('辰', { 辰: { major: ['天機', '天梁'] }, 午: { major: ['天同', '太陰'] } })), []);
});

test('紫微重點：命宮、身宮、命主身主、生年四化、強弱宮、大限、今年流年都整理出來', async () => {
  const { buildZiwei } = await import('../js/core/ziwei.js');
  const { ziweiSummary, BODY_PALACE_TEXT, SOUL_STAR_TEXT, BODY_STAR_TEXT } = await import('../js/core/ziwei-summary.js');
  const input = { date: { y: 1990, m: 8, d: 15 }, time: { h: 6, mi: 20 }, tz: 'Asia/Taipei', place: { lon: 121.5, lat: 25.04 }, fold: null };
  const z = buildZiwei(input, { gender: '男', at: { y: 2026, m: 11, d: 25 } });
  const s = ziweiSummary(z);
  assert.deepEqual(s.ming.stars, ['天機', '天梁']);
  assert.ok(s.ming.text.length > 10);
  assert.equal(s.body.palace, '遷移');
  assert.equal(s.soul.star, '廉貞');
  assert.equal(s.bodyStar.star, '火星');
  assert.ok(s.soul.text && s.bodyStar.text);
  // 庚年生：太陽化祿、武曲化權、太陰化科、天同化忌（依祿權科忌排）
  assert.deepEqual(s.mutagens.map((m) => `${m.star}${m.mutagen}`), ['太陽化祿', '武曲化權', '太陰化科', '天同化忌']);
  assert.ok(s.mutagens.every((m) => m.text.startsWith(`${m.star}${m.mutagen}在${m.palace}`)));
  // 強弱宮不重疊；大限由小到大、只有一步是「現在」（2026 年虛歲 37：34–43 田宅）
  assert.ok(s.strong.every((p) => !s.weak.includes(p)));
  for (let i = 1; i < s.decades.length; i += 1) assert.ok(s.decades[i].from > s.decades[i - 1].from);
  assert.deepEqual(s.decades.filter((d) => d.current).map((d) => `${d.from}-${d.to}${d.palace}`), ['34-43田宅']);
  assert.ok(s.decades.every((d) => d.focus));
  // 2026 丙午年：天同化祿、天機化權、文昌化科、廉貞化忌
  assert.deepEqual(s.year.mutagens.map((m) => `${m.star}${m.mutagen}`), ['天同化祿', '天機化權', '文昌化科', '廉貞化忌']);
  assert.ok(s.year.palace && s.year.domain);
  // 文字涵蓋：身宮只會在六個宮；命主七顆、身主七顆
  assert.deepEqual(Object.keys(BODY_PALACE_TEXT).sort(), ['命宮', '夫妻', '官祿', '福德', '財帛', '遷移'].sort());
  assert.equal(Object.keys(SOUL_STAR_TEXT).length, 7);
  assert.equal(Object.keys(BODY_STAR_TEXT).length, 7);
});

// V2 B5：以前紫微只有生年和流年兩層四化，現在這步大限的四化（大限那一宮的天干帶出來的）沒列。
// 2026-12-22 使用者同意算進「順或辛苦」：落在大限那一宮三方四正的，和生年四化同一張分數表
test('大限四化算進「這十年」：王小明走田宅大限（癸干），貪狼化忌在對宮子女，從順變平；童限、沒有流運時不列（V2 B5）', async () => {
  const { ziweiSummary } = await import('../js/core/ziwei-summary.js');
  const me = { date: { y: 1990, m: 8, d: 15 }, time: { h: 6, mi: 20 }, tz: 'Asia/Taipei', place: { lon: 121.5, lat: 25.04 }, fold: null };
  const z = buildZiwei(me, { gender: '男', at: { y: 2026, m: 12, d: 18 } });
  const s = ziweiSummary(z);
  assert.equal(s.decade.palace, '田宅');
  assert.equal(s.decade.stem, '癸');
  assert.equal(palace(z, '田宅').stem, '癸', '宮干就是大限那一宮的天干');
  // 癸干：破軍化祿、巨門化權、太陰化科、貪狼化忌
  assert.deepEqual(s.decade.mutagens.map((m) => `${m.star}${m.mutagen}在${m.palace}`), ['破軍化祿在僕役', '巨門化權在夫妻', '太陰化科在財帛', '貪狼化忌在子女']);
  // 手算對過：田宅宮三方四正本命 4 分（順），貪狼化忌在對宮子女 -2 → 2 分（平）；破軍、巨門、太陰不在這四宮，不算
  const now = decadeSanFang(z, palace(z, '田宅'));
  assert.deepEqual([now.natal, now.score, now.tone, now.own], ['good', 2, 'mid', [{ mutagen: '化忌', star: '貪狼', palace: '子女' }]]);
  assert.equal(sanFang(z, palace(z, '田宅')).score, 4, '看本命田宅宮（強弱宮、點開的說明）照舊只看本命');
  assert.deepEqual([s.decade.natal, s.decades.find((d) => d.current).tone], ['good', 'mid']);
  // 官祿大限（甲干）：太陽化忌在對宮夫妻，-1 → -3，平變辛苦；命宮大限（庚干）：太陰化科 +1、天同化忌 -2，-2 → -3
  const at = (name) => { const d = decadeSanFang(z, palace(z, name)); return [d.score, d.tone, d.own.map((m) => m.star + m.mutagen)]; };
  assert.deepEqual([at('官祿'), at('命宮')], [[-3, 'bad', ['太陽化忌']], [-3, 'bad', ['太陰化科', '天同化忌']]]);
  for (const d of s.decades) assert.equal(d.tone, decadeSanFang(z, palace(z, d.palace)).tone, d.palace);
  assert.equal(ziweiSummary(buildZiwei(me, { gender: '男' })).decade, null, '沒有 at 就沒有流運');
  // 童限（2023-01-17 16:00 女孩，火六局 6 歲才起運）不列；同一天 10:00 已經在命宮大限（戊干）
  const girl = (h) => buildZiwei({ date: { y: 2023, m: 1, d: 17 }, time: { h, mi: 0 }, tz: 'Asia/Taipei', place: null, fold: null }, { gender: '女', at: { y: 2026, m: 12, d: 20 } });
  assert.equal(ziweiSummary(girl(16), { life: 'young' }).decade, null);
  const g10 = ziweiSummary(girl(10), { life: 'young' }).decade;
  assert.deepEqual([g10.palace, g10.stem], ['命宮', '戊']);
  assert.deepEqual(g10.mutagens.map((m) => `${m.star}${m.mutagen}在${m.palace}`), ['貪狼化祿在兄弟', '太陰化權在夫妻', '右弼化科在田宅', '天機化忌在福德']);
  // 掃一批：宮干都等於大限那一宮的天干，四顆星都找得到宮
  let n = 0;
  for (let y = 1940; y <= 2020; y += 8) for (const m of [3, 9]) for (const h of [2, 14]) {
    const c = buildZiwei({ date: { y, m, d: 10 }, time: { h, mi: 0 }, tz: 'Asia/Taipei', place: null, fold: null }, { gender: (y + m) % 2 ? '男' : '女', at: { y: 2026, m: 12, d: 18 } });
    const { decade } = ziweiSummary(c);
    if (!decade) continue;
    n += 1;
    assert.equal(palace(c, decade.palace).stem, decade.stem, `${y}-${m} ${h}`);
    // 算分用的是「宮干查四化表」，要和 iztro 給的大限四化同一組；落在三方四正的一顆都不能漏
    const sf = decadeSanFang(c, palace(c, decade.palace));
    const four = sf.list.map((x) => x.palace.name);
    assert.deepEqual(sf.own.map((x) => x.star + x.mutagen + x.palace), decade.mutagens.filter((x) => four.includes(x.palace)).map((x) => x.star + x.mutagen + x.palace), `${y}-${m} ${h}`);
    assert.equal(decade.mutagens.filter((x) => x.palace).length, 4, `${y}-${m} ${h}`);
  }
  assert.ok(n >= 30, `掃到 ${n} 張有大限的盤`);
});
