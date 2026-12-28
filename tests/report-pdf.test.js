// 「整本報告」排得對不對（js/ui/report-pdf.js）。離線可跑，用假的畫布記下每一頁每一段字畫在哪；內容對不對在 report.test.js。
// 為什麼要量：PDF 傳出去就改不了，十幾頁也不會有人每一頁都檢查一次。真的瀏覽器產生的檔由 tests/e2e 看。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PAPER } from '../js/ui/palette.js';
import { fakeCanvas, overlap } from './helpers/canvas.js';
import { WHO } from './helpers/overview.js';
import { crowd } from './helpers/people.js';
import { reportOf } from './helpers/report.js';

const DEC = { y: 2026, m: 12, d: 27 };
const JAN = { y: 2027, m: 1, d: 10 };

const made = [];
globalThis.document = { createElement: () => { const c = fakeCanvas(); made.push(c); return c; } };
const { renderReport } = await import('../js/ui/report-pdf.js');

const cases = [
  ...Object.entries(WHO).map(([who, p]) => [who, p, DEC]),
  ['名字很長', { ...WHO.王小明, name: '王小明的弟弟阿哲（住板橋）', fullName: '歐陽小明' }, JAN],
  ['英文名字很長', { ...WHO.林小美, name: 'Alexandria-Montgomery-Wellington-III', fullName: '' }, DEC],
  ['填過工作、做過測驗', { ...WHO.林小美, career: { current: 'swe', targets: ['product', 'ai_builder'] }, quiz: { riasec: { R: 30, I: 40, A: 75, S: 60, E: 80, C: 20 }, big5: { E: 72, A: 55, C: 35, S: 50, O: 70 } } }, DEC],
  ...Array.from({ length: 48 }, (_, k) => [`第 ${k} 位`, { ...crowd(k), name: '某某某', fullName: k % 2 ? '王小明' : '' }, k % 3 ? DEC : JAN]),
];
/** 每一本：{ at, r 報告的資料, pages: [{ texts, circles, width, height, links, title }] } */
const books = [];
function print(at, r) {
  made.length = 0;
  // 同一張畫布重複用：要下一頁之前先把這一頁抄下來（App 裡是先轉成圖檔）
  const pages = [];
  for (const { canvas, title, links } of renderReport(r)) pages.push({ texts: [...canvas.log], circles: [...canvas.circles], width: canvas.width, height: canvas.height, links, title });
  books.push({ at, r, pages, canvases: made.length });
}
for (const [at, p, today] of cases) {
  const { report, hidden } = await reportOf(p, today);
  print(at, report);
  print(`${at}（匿名）`, hidden);
}
// 綜合不到 50 分的工作才標「當備案」，這批人剛好都沒有：改一份資料，看印不印得出來
const low = structuredClone(books[0].r);
low.chapters.find((c) => c.id === 'work').jobs.list[0].low = true;
print('有當備案的工作', low);
// 「一頁看完」最擠的一種：兩格都寫滿三件、每一件都又旺又要留意，天生的樣子也寫滿（少填出生時間和性別）。
// 81 位虛構人物最多只碰到一格兩件，用拼的
for (const at of ['阿傑', '英文名字很長']) {
  const full = structuredClone(books.find((b) => b.at === at).r);
  Object.assign(full, { traits: ['細膩敏感、直覺強', '做事認真、負責任'], gap: '沒填出生時間：少看紫微和上升星座，八字只看年、月、日。' });
  for (const y of full.years) Object.assign(y, { text: '最要小心：守成為主，避免借貸作保、衝動投資；健康檢查、保險先做好。', chance: '財運、感情、置產', care: '錢財（進得來，也出得快）、感情與伴侶（緣分旺，摩擦也多）、家人與住所（可以搬家，先評估好）' });
  print(`${at}（最擠的一種）`, full);
}
const plain = (t) => String(t).replace(/\s/g, '');
/** 除了頁尾（報告名、頁碼）以外的字 */
const bodyOf = (page) => page.texts.slice(0, -2);
const bottom = (page) => Math.max(...bodyOf(page).map((t) => t.y));
/** 最下面那一行：前面的標籤和後面的字算同一行。night：畫在深色塊裡（章首、老師叮嚀） */
function lastLine(page) {
  const line = bodyOf(page).filter((t) => t.y > bottom(page) - 3);
  return { text: plain(line.map((t) => t.text).join('')), night: line.every((t) => [PAPER.nightText, PAPER.nightGold, PAPER.nightSub].includes(t.color)) };
}

test('每一頁都是 A4 的比例；字在頁內、不小於 22px、互不相疊', () => {
  for (const { at, pages } of books) {
    for (const [i, { texts, width, height }] of pages.entries()) {
      const where = `${at}第 ${i + 1} 頁`;
      assert.ok(Math.abs(height / width - 297 / 210) < 0.001, `${where}：${width}×${height} 不是 A4 的比例`);
      const [k, W] = [texts[0].k, 1080];
      assert.equal(width / k, W, where);
      for (const t of texts) {
        assert.ok(t.left >= 0 && t.right <= W, `${where}：「${t.text}」超出左右（${Math.round(t.left)}～${Math.round(t.right)}）`);
        assert.ok(t.y - t.size / 2 >= 0 && t.y + t.size / 2 <= height / k, `${where}：「${t.text}」超出上下`);
        assert.ok(t.size >= 22, `${where}：「${t.text}」只有 ${t.size}px，手機上看不清楚`);
        // 改畫布大小會清掉設定：每一頁都要重設，忘了的話整頁的字會往上跑半個字、大小也不對
        assert.ok(t.base === 'middle' && t.k === k, `${where}：「${t.text}」沒有照這一頁的設定畫`);
      }
      for (const [n, a] of texts.entries()) for (const b of texts.slice(n + 1)) assert.ok(overlap(a, b) < 0.1, `${where}：「${a.text}」和「${b.text}」疊在一起`);
    }
  }
});

test('報告的資料每一句都印到、頁尾的頁碼連號；匿名版沒有命盤、名字、生日', () => {
  for (const { at, r, pages } of books) {
    const all = plain(pages.map((p, i) => (i ? bodyOf(p) : p.texts).map((t) => t.text).join('')).join(''));
    const has = (t) => t && assert.ok(all.includes(plain(t)), `${at}：報告上沒有「${t}」`);
    [r.name || '命盤報告', r.footer, r.closing, r.gap, r.say.cover, r.say.decade, r.say.basis, r.table.best?.years, r.table.worst?.years].forEach(has);
    (r.traits.length ? [...r.traits, r.fit, r.lesson, r.fix] : [r.traitText]).forEach(has);
    for (const y of r.years) [y.label, y.level, y.text, y.chance, y.care].forEach(has);
    for (const a of r.areas) has(`${a.label}${a.text}`);
    for (const y of r.decade) has(`${y.label}${y.level}${y.text}${y.chance && `機會${y.chance}`}${y.care && `留意${y.care}`}`);
    for (const g of r.guard) has(`${g.label}${g.text}`);
    for (const l of r.lucky) [l.label, l.value].forEach(has);
    for (const c of r.chapters) {
      has(`${c.title}${c.badge}${c.lead}${c.verdict}${c.todo.join('')}${c.closing && `叮嚀${c.closing}`}`);
      for (const p of c.points) has(`${p.claim}${p.so}`);
      for (const s of c.steps) [s.title, ...s.steps].forEach(has);
      for (const t of c.traits || []) [t.label, `長處${t.edge}`, t.use && `發揮${t.use}`, `要防${t.risk}`, ...t.fix].forEach(has);
      for (const x of c.pull || []) has(`${x.text}${x.pick && `測驗偏「${x.pick}」。`}`);
      for (const j of c.jobs?.list || []) has(`${j.label}${j.items.join('、')}${j.low ? '（當備案）' : ''}`);
      if (c.jobs?.list.length) has(c.jobs.title);
      [c.promo && `升官年${c.promo}`, ...c.notes].forEach(has);
    }
    [...r.basis.cites, ...r.basis.limits, `流派${r.basis.schools.join('、')}`, r.basis.dates.join('；')].forEach(has);
    pages.slice(1).forEach((p, i) => assert.deepEqual(p.texts.slice(-2).map((t) => t.text), [r.title, `${i + 2}／${pages.length}`], at));
    if (!r.chart) {
      assert.doesNotMatch(all, /命宮|八字：|太陽.{1,3}座・月亮/, `${at}：匿名版印了命盤`);
      assert.equal(pages[0].title, '命盤報告', at);
      continue;
    }
    [r.chart.born, r.chart.lunar, r.chart.sky, r.say.chart].forEach(has);
    for (const p of r.chart.palaces || []) has(`${p.name}${p.body ? '身' : ''}${p.short}`);
    if (r.chart.naming) has(r.chart.naming.verdict);
  }
});

test('分頁：一頁看完只佔一頁；小標題、章首不單獨留在頁尾，最後一條不單獨掉到下一頁；沒有幾乎空白的頁', () => {
  for (const { at, r, pages } of books) {
    assert.match(plain(pages[1].texts[0].text), /^一頁看完$/, at);
    assert.equal(pages[2].texts[0].text, '未來 10 年', `${at}：一頁看完流到第二頁`);
    const heads = new Set(['要留意的事，這樣做', '依據與限制', '出處', '限制', ...r.chapters.flatMap((c) => [c.jobs?.title, ...c.steps.map((s) => s.title), ...(c.traits || []).map((t) => t.label)])].filter(Boolean).map(plain));
    for (const [i, page] of pages.entries()) {
      if (!i) continue;
      const { text: last, night } = lastLine(page);
      const where = `${at}第 ${i + 1} 頁最後一行是「${last}」`;
      assert.ok(!heads.has(last), `${where}：小標題和內容分開了`);
      assert.ok(!night || plain(r.closing).includes(last), `${where}：章首和第一段分開了`);
      // 最後一頁本來就可能只有半頁；其他頁至少印到三成
      if (i < pages.length - 1) assert.ok(bottom(page) > 450, `${where}：這一頁幾乎是空的`);
    }
    // 四條以上的卡片拆到下一頁時，不會只剩最後一條自己一頁
    const pageOf = (t) => pages.findIndex((p) => plain(p.texts.map((x) => x.text).join('')).includes(plain(t)));
    for (const list of [r.decade.map((y) => y.label), ...r.chapters.map((c) => c.points.map((p) => p.claim))]) {
      if (list.length < 4) continue;
      assert.equal(pageOf(list.at(-1)), pageOf(list.at(-2)), `${at}：「${list.at(-1)}」自己掉到下一頁`);
    }
    assert.ok(pages.length <= 18, `${at}：${pages.length} 頁太長`);
  }
});

test('目錄：每一章都列、頁碼和實際的頁對得上，點下去的位置就是那一章的標題', () => {
  for (const { at, r, pages } of books) {
    const [first, ...rest] = pages;
    for (const p of rest) assert.deepEqual(p.links, [], at);
    const words = first.texts.map((t) => t.text);
    const want = ['一頁看完', '未來 10 年', ...r.chapters.map((c) => c.title), ...(r.chart ? ['命盤'] : []), '叮嚀', '依據與限制'];
    const H = first.height / first.texts[0].k;
    const listed = first.links.map((l) => {
      const inside = first.texts.filter((t) => t.y > l.y * H && t.y < (l.y + l.h) * H && t.left >= l.x * 1080 - 1 && t.left < (l.x + l.w) * 1080).map((t) => t.text);
      const [title, no] = inside;
      assert.equal(Number(no), l.page + 1, `${at}：「${title}」的頁碼`);
      const target = pages[l.page].texts.filter((t) => t.y > l.to * H).sort((a, b) => a.y - b.y || a.left - b.left)[0].text;
      assert.equal(target.replace(/^老師/, ''), title, `${at}：點「${title}」跳到「${target}」`);
      return title;
    });
    assert.deepEqual([...listed].sort(), [...want].sort(), at);
    assert.ok(listed.every((t) => words.includes(t)), at);
    // 目錄照頁碼排
    assert.deepEqual(first.links.map((l) => l.page), first.links.map((l) => l.page).sort((a, b) => a - b), `${at}：目錄的順序`);
  }
});

test('封面：羅盤不壓到名字和目錄；名字放得下一行就寫一行（縮小字），太長才換行', () => {
  for (const { at, r, pages: [first] } of books) {
    const big = first.circles.reduce((a, b) => (b.r > a.r ? b : a));
    assert.ok(big.y - big.r >= 0, `${at}：羅盤超出上緣`);
    assert.ok(big.r > 100, `${at}：羅盤只剩 ${big.r}`);
    // 正中間那個字是生肖印章，本來就在羅盤裡；其他的字都在羅盤下面
    const rest = first.texts.filter((t) => !(t.text === r.seal && Math.abs(t.y - big.y) < 10));
    assert.equal(rest.length, first.texts.length - 1, `${at}：印章不在羅盤正中間`);
    for (const t of rest) assert.ok(t.y - t.size / 2 >= big.y + big.r, `${at}：羅盤壓到「${t.text}」`);
  }
  // 名字是「命盤報告」上面那幾行大字
  const names = (at) => {
    const { r, pages: [first] } = books.find((b) => b.at === at);
    const rest = first.texts.filter((t) => t.text !== r.seal);
    return rest.slice(0, rest.findIndex((t) => t.text === '命盤報告')).map((t) => t.text);
  };
  assert.deepEqual(names('名字很長'), ['王小明的弟弟阿哲（住板橋）']);
  assert.equal(names('英文名字很長').join(''), 'Alexandria-Montgomery-Wellington-III');
});

test('整本只用一張畫布：十幾頁同時攤開要兩百多 MB，iPhone 會當掉', () => {
  for (const { at, canvases } of books) assert.equal(canvases, 1, at);
});
