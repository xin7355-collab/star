// 玄空飛星宅盤（七大系統工作包 9）：用房子的坐向（二十四山）和入住那年的「運」排宅盤——運盤、山星、向星，
// 再和今年、這個月的九宮飛星疊在一起看。規則照沈氏玄空的「下卦」起星；出處和兩個外部排盤的逐盤對照在 docs/DECISIONS.md（2026-12-07）。
// ・只排下卦、不排替卦：大門度數靠近兩個山的交界（兼向）時，很多老師改用替卦，結果會不一樣，所以量到交界附近要提醒。
// ・山星看人（健康、人緣；睡覺、讀書的地方），向星看財（大門、常走動的地方）；當運的星最有力，五黃、二黑最要小心。
// 純函式，可在 Node 測試；坐向、入住年只存在這支手機（views/tool-fengshui.js）。

import { MOUNTAINS, norm } from './compass.js';
import { place } from './fengshui.js';

// 洛書的飛行順序：中宮 → 西北 → 西 → 東北 → 南 → 北 → 西南 → 東 → 東南（和年月飛星同一條路線）
const PATH = ['中', '西北', '西', '東北', '南', '北', '西南', '東', '東南'];
const DIR8 = ['北', '東北', '東', '東南', '南', '西南', '西', '西北'];
// 洛書原位：一白在北、二黑在西南、三碧在東……五黃在中宮
const HOME = { 1: '北', 2: '西南', 3: '東', 4: '東南', 5: '中', 6: '西北', 7: '西', 8: '東北', 9: '南' };
// 玄空的二十四山陰陽：四維卦（乾坤艮巽）、四陽干（甲丙庚壬）、四生支（寅申巳亥）為陽，其餘為陰。
// 和三合派不一樣（例如丙山在玄空是陽、在三合是陰），不能拿別派的陰陽表來用
const YANG = '甲丙庚壬乾坤艮巽寅申巳亥';
// 元龍：方位正中那一山是天元，順時針下一山是人元、逆時針那一山是地元（例：北方壬地元、子天元、癸人元）。
// MOUNTAINS 從子（0°）開始、每山 15°，所以「序號除以 3 的餘數」0、1、2 剛好是天、人、地元；
// 這裡存的是「同一元龍的山離該方位正中那一山差幾格」
const YUAN_SHIFT = [0, 1, -1];
export const STAR_NAME = { 1: '一白', 2: '二黑', 3: '三碧', 4: '四綠', 5: '五黃', 6: '六白', 7: '七赤', 8: '八白', 9: '九紫' };

const indexOf = (m) => MOUNTAINS.indexOf(m);
const dirOfIndex = (i) => DIR8[Math.round(i / 3) % 8];
const isYang = (m) => YANG.includes(m);

/**
 * 入住（或大修）那年的運：一運從 1864 年開始，每運 20 年，九個運 180 年一輪（2004～2023 八運、2024～2043 九運）。
 * 以立春換年：一月、二月初（立春前）搬進去的算前一年，畫面上有寫。
 */
export function periodOfYear(year) {
  return Math.floor(((((year - 1864) % 180) + 180) % 180) / 20) + 1;
}

/** 從中宮的星出發，照洛書路線順飛（每一宮加 1）或逆飛（減 1） */
function fly(center, forward) {
  const at = {};
  PATH.forEach((dir, k) => {
    at[dir] = ((center - 1 + (forward ? k : 9 - k)) % 9) + 1;
  });
  return at;
}

/**
 * 入中宮的山星（或向星）往哪邊飛：到這顆星的洛書原位，找和坐山（或向首）同一元龍的那一山，陽順陰逆。
 * 五黃沒有自己的方位，看坐山（或向首）本身的陰陽。
 */
function forwardOf(star, ownIndex) {
  if (star === 5) return isYang(MOUNTAINS[ownIndex]);
  const middle = DIR8.indexOf(HOME[star]) * 3;
  return isYang(MOUNTAINS[(middle + YUAN_SHIFT[ownIndex % 3] + 24) % 24]);
}

const FORMATION = {
  wang: { name: '旺山旺向', tone: 'good', text: '當運的山星在坐山（房子後面）、當運的向星在向首（前面），是最標準的好格局：前面明亮開闊、常有人走動，後面有實牆或高的家具靠著，就配合得上。' },
  reversed: { name: '上山下水', tone: 'bad', text: '當運的山星跑到前面、向星跑到後面，傳統說是比較不利的格局：佈置反過來用——前面放高的櫃子或屏風當靠山，後面保持明亮、常開窗走動。' },
  'double-face': { name: '雙星到向', tone: 'info', text: '當運的山星和向星都在前面：前面最好先有一片開闊（門前空地、大窗），再遠一點有高的東西當靠（大樓、大樹）；門口保持明亮、常走動。' },
  'double-sit': { name: '雙星到坐', tone: 'info', text: '當運的山星和向星都在後面：後面最好有空間又有靠（後陽台、後面的大窗），保持明亮、常走動；前面不用特別開闊。' },
};

/** 全盤的特殊格局：伏吟、反吟（五黃入中）、合十、三般卦 */
function patternsOf(c) {
  const out = [];
  const dirs = PATH;
  for (const [key, star, label, area] of [['mountain', c.mountain['中'], '山星', '人丁、健康'], ['water', c.water['中'], '向星', '財運']]) {
    if (star !== 5) continue;
    const fw = c.forward[key];
    out.push(fw
      ? { key: `${key}-fuyin`, tone: 'bad', name: `${label}伏吟`, text: `五黃入中宮順飛，${label}九宮都回到原位（伏吟），傳統認為${area}容易停滯不前；${label}的旺星位置要多加強、保持流通。` }
      : { key: `${key}-fanyin`, tone: 'bad', name: `${label}反吟`, text: `五黃入中宮逆飛，${label}九宮都跑到對面的位置（反吟），傳統認為${area}起伏比較大；重要的位置保持安靜整齊，少大動。` });
  }
  if (dirs.every((d) => c.base[d] + c.mountain[d] === 10)) out.push({ key: 'mountain-he10', tone: 'good', name: '山星合十', text: '每一宮的運星和山星加起來都是 10（合十），傳統認為人丁、健康、人緣穩定。' });
  if (dirs.every((d) => c.base[d] + c.water[d] === 10)) out.push({ key: 'water-he10', tone: 'good', name: '向星合十', text: '每一宮的運星和向星加起來都是 10（合十），傳統認為財運穩定、進財順。' });
  const sets = dirs.map((d) => [c.base[d], c.mountain[d], c.water[d]]);
  // 連珠：三顆星是三個相連的數（9 接 1）；父母：三顆星剛好是 1、4、7 或 2、5、8 或 3、6、9 各一組
  const chain = (t) => { const s = new Set(t); return [...s].length === 3 && t.some((n) => s.has((n % 9) + 1) && s.has(((n + 1) % 9) + 1)); };
  const parents = (t) => new Set(t.map((n) => n % 3)).size === 1 && new Set(t).size === 3;
  if (sets.every(chain)) out.push({ key: 'chain', tone: 'good', name: '連珠三般卦', text: '每一宮的運星、山星、向星都是三個連號的數（連珠三般卦），傳統認為是少見的好格局，九宮的氣都通。' });
  if (sets.every(parents)) out.push({ key: 'parents', tone: 'good', name: '父母三般卦', text: '每一宮的運星、山星、向星剛好是 1、4、7 或 2、5、8 或 3、6、9 一組（父母三般卦），傳統認為是少見的好格局。' });
  return out;
}

/**
 * 排宅盤（下卦）。
 * @param {{sit:string, period:number}} o sit 是坐山（二十四山的一個字），period 是房子的運（1～9）
 * @returns {{sit:string, face:string, sitDir:string, faceDir:string, period:number, label:string,
 *   base:object, mountain:object, water:object, forward:{mountain:boolean, water:boolean},
 *   formation:{key:string, name:string, tone:string, text:string}, patterns:object[]}}
 *   base／mountain／water 都是 {方位: 星}（含「中」）
 */
export function houseChart({ sit, period }) {
  const si = indexOf(sit);
  if (typeof sit !== 'string' || sit.length !== 1 || si < 0) throw new RangeError(`坐山「${sit}」不是二十四山裡的一個`);
  if (!Number.isInteger(period) || period < 1 || period > 9) throw new RangeError(`運要是 1～9 的整數，收到 ${period}`);
  const fi = (si + 12) % 24;
  const sitDir = dirOfIndex(si);
  const faceDir = dirOfIndex(fi);
  const base = fly(period, true);
  const mStar = base[sitDir];
  const wStar = base[faceDir];
  const forward = { mountain: forwardOf(mStar, si), water: forwardOf(wStar, fi) };
  const mountain = fly(mStar, forward.mountain);
  const water = fly(wStar, forward.water);
  // 四種格局直接看當運的山星、向星落在哪裡，不用飛的方向推（測試另外驗證兩者一致）
  const mSit = mountain[sitDir] === period;
  const wFace = water[faceDir] === period;
  const key = mSit && wFace ? 'wang' : !mSit && !wFace ? 'reversed' : wFace ? 'double-face' : 'double-sit';
  const c = { sit, face: MOUNTAINS[fi], sitDir, faceDir, period, label: `${sit}山${MOUNTAINS[fi]}向`, base, mountain, water, forward, formation: { key, ...FORMATION[key] } };
  c.patterns = patternsOf(c);
  return c;
}

/**
 * 用羅盤量到的「向」的度數（大門外面朝的方向）：哪一山、離交界多遠。
 * 離兩山的交界不到 3°（離正中超過 4.5°）就是兼向，很多老師會改用替卦；交界剛好也是兩個方位的分界（出卦）時更要小心。
 * @returns {{face:string, sit:string, deg:number, gap:number, near:string|null, crossDir:boolean}}
 */
export function facingFromDegree(deg) {
  const d = norm(deg);
  const i = Math.round(d / 15) % 24;
  const off = norm(d - i * 15 + 180) - 180; // 離這一山正中幾度（-7.5～7.5）
  const gap = 7.5 - Math.abs(off);
  const j = (i + (off >= 0 ? 1 : 23)) % 24;
  return {
    face: MOUNTAINS[i],
    sit: MOUNTAINS[(i + 12) % 24],
    deg: Math.round(d * 10) / 10,
    gap: Math.round(gap * 10) / 10,
    near: gap < 3 ? MOUNTAINS[j] : null,
    crossDir: gap < 3 && dirOfIndex(i) !== dirOfIndex(j),
  };
}

/**
 * 用羅盤量到的向要提醒什麼：正向只報度數；兼向、出卦提醒可能要改用替卦。
 * @param f facingFromDegree 的結果
 * @returns {{warn:boolean, text:string}}
 */
export function facingNote(f) {
  const head = `用手機羅盤量到向 ${f.deg}°：${f.sit}山${f.face}向。`;
  if (!f.near) return { warn: false, text: `${head}離兩山的交界還有 ${f.gap}°，照下卦排就可以。` };
  return {
    warn: true,
    text: `${head}離${f.face}和${f.near}的交界只差 ${f.gap}°（兼向${f.crossDir ? '，而且跨到另一個方位，叫出卦' : ''}）：很多老師會改用替卦，排出來的星可能不一樣。可以多量幾次，或請老師到現場看。`,
  };
}

/** 量坐向的做法（羅盤面板裡的說明） */
export const HOUSE_MEASURE = '站在大門內、面向門外，手機平放、螢幕朝上、頭朝門外，等數字穩定再按「用這個方向當向」。量到的是「向」，正後方就是「坐」；離開鐵門、電器和磁鐵量比較準。';

const ROLE = { mountain: '山星', water: '向星' };
const nextStar = (n) => (n % 9) + 1;

/** 宅盤裡要小心的星：五黃、二黑；當運和下一運的星是旺氣、生氣（五運的五黃、一運的二黑），不能同時叫人避開 */
export const avoidStars = (now) => [5, 2].filter((x) => x !== now && x !== nextStar(now));

/**
 * 這間房子要注意的地方：格局、當運的財星與人丁星在哪裡、未來的財星、宅盤的五黃二黑，疊上今年的年煞和這個月的五黃。
 * @param c houseChart 的結果
 * @param {{now:number, bad:Record<string,string[]>, monthAt:object, year:number, before?:{m:number,d:number}|null}} o now 是現在的運；
 *   bad 是今年的年煞（fengshui.js 的 badDirs：五黃、二黑、太歲、歲破），和同一頁的佈置重點、飛星卡同一份；
 *   以前只疊今年的五黃，飛星卡寫南方有五黃、太歲，宅盤只講五黃，沒提太歲、歲破和今年的二黑到大門（V2 F4）。
 *   monthAt 是這個月飛星的 {方位: 星}；before 是隔年 1 月到立春前（bazi.js 的 beforeLiChun）：那時的年飛星還是上一年的，「今年」「這一年」改講「立春前」
 * @returns {{key:string, dir?:string, tone:'good'|'bad'|'info', title:string, text:string}[]}
 */
export function houseAdvice(c, { now, bad, monthAt, year, before = null }) {
  const out = [];
  const f = c.formation;
  const stale = c.period !== now
    ? `這是${STAR_NAME[c.period].slice(0, 1)}運的盤；現在是${STAR_NAME[now].slice(0, 1)}運，原本當運的${STAR_NAME[c.period]}已經退氣，佈置改看${STAR_NAME[now]}（現在當運的星）在哪裡。想換成新的運，傳統做法是大修（換大門、屋頂或整間重新裝修）。`
    : '';
  out.push({ key: 'formation', tone: f.tone, title: `${c.label}・${f.name}`, text: `${f.text}${stale}` });
  for (const p of c.patterns) out.push({ key: p.key, tone: p.tone, title: p.name, text: p.text });
  const find = (role, n) => PATH.find((d) => c[role][d] === n);
  const wealth = find('water', now);
  const people = find('mountain', now);
  out.push({ key: 'wealth', dir: wealth, tone: 'good', title: `財星（當運的向星${STAR_NAME[now]}）在${place(wealth)}`,
    text: wealth === '中' ? '在房子中央：中間保持開闊明亮、別堆雜物，常在這裡活動。' : '宜動：大門、客廳、常走動的地方在這一邊最好；保持明亮乾淨，可以擺流動的水（魚缸、流水擺件）。' });
  out.push({ key: 'people', dir: people, tone: 'good', title: `人丁星（當運的山星${STAR_NAME[now]}）在${place(people)}`,
    text: people === '中' ? '在房子中央：中間保持安定，別放雜亂、會一直響的東西。' : '宜靜：臥室、書房在這一邊最好；靠牆擺高的櫃子或厚重的家具當靠山。' });
  const future = find('water', nextStar(now));
  out.push({ key: 'future', dir: future, tone: 'info', title: `未來的財星（${STAR_NAME[nextStar(now)]}向星）在${place(future)}`, text: '下一個運才當旺，現在已經可以用：這一邊也適合常走動、保持明亮。' });
  // 宅盤本身的五黃、二黑（山星或向星）：一間房子最多四個位置，逐一列
  const flagged = new Map();
  for (const role of ['water', 'mountain']) {
    for (const n of avoidStars(now)) {
      const d = find(role, n);
      if (!flagged.has(d)) flagged.set(d, []);
      flagged.get(d).push(`${STAR_NAME[n]}${ROLE[role]}`);
    }
  }
  // 飛星（五黃、二黑）是飛到那裡的；太歲、歲破是那一年地支的方位，沒有「飛」，分開講
  const isStar = (w) => w === '五黃' || w === '二黑';
  for (const [d, what] of flagged) {
    const yb = bad[d] || [];
    const fly = yb.filter(isStar);
    const sit = yb.filter((w) => !isStar(w));
    const parts = [fly.length ? `${fly.join('、')}又飛到這裡` : '', sit.length ? `${sit.join('、')}${fly.length ? '也' : ''}在這一邊` : ''].filter(Boolean);
    const extra = parts.length ? `${year} 年的${parts.join('，')}，和宅盤疊在一起，${before ? `立春（${before.m}/${before.d}）前` : '這一年'}特別別動工、少久待。` : '';
    out.push({ key: `bad-${d}`, dir: d, tone: 'bad', title: `${place(d)}：${what.join('、')}`, text: `宜靜：別放常用的東西、別動工裝修；可以擺金屬（銅葫蘆、六帝錢）化解，別放紅色和燈。${extra}` });
  }
  // 今年的年煞到大門這一邊（向首）：最常進出的地方，提醒一次。太歲、歲破的地方不動土（《欽定協紀辨方書》卷三，出處見 fengshui.js badDirs），
  // 金屬擺件是化五黃、二黑（土）的，只碰上太歲、歲破時不叫人擺（和飛星卡「保持明亮乾淨就好，不另外擺東西」一致）
  const door = bad[c.faceDir] || [];
  if (door.length) out.push({ key: 'year-door', dir: c.faceDir, tone: 'bad', title: `${year} 年向首（${c.faceDir}）有${door.join('、')}`, text: `大門這一邊${before ? `立春（${before.m}/${before.d}）前` : '今年'}別動工、別換門；${door.some(isStar) ? '門口放一個金屬擺件，' : ''}出入保持安靜整齊。` });
  if (monthAt[c.faceDir] === 5) out.push({ key: 'month-door', dir: c.faceDir, tone: 'bad', title: `這個月五黃到向首（${c.faceDir}）`, text: '這個月大門這一邊別動工，門口保持整齊安靜。' });
  return out;
}

/** 宅盤的說明（摺疊裡）：怎麼看坐向、入住年、山星向星、為什麼不排替卦 */
export const HOUSE_HELP = [
  '坐向：站在大門內、面向門外，手機平放、頭朝門外量到的方向是「向」，正後方是「坐」。公寓也有人用採光最好、最開闊的那一面（大落地窗、陽台）當向，兩種都可以排排看。',
  '入住年：搬進去那一年（一月、二月初立春前搬的，算前一年）。後來大修過（換大門、屋頂、整間重新裝修）的，用大修那一年。',
  '運盤是那一運的星，山星看人（健康、人緣，睡覺、讀書的地方），向星看財（大門、常走動的地方）。現在是 2024～2043 年的九運，九紫最旺。',
  '這裡排的是「下卦」。大門的度數靠近兩個山的交界（兼向）時，很多老師會改用替卦，排出來的星不一樣；用手機羅盤量的話，量到交界附近會提醒。',
  '風水是民俗說法，只是參考：真正讓家住得舒服的是採光、通風和整齊。',
];
