// 共用出處表（V2 第 2 輪 L4）：畫面字串裡的《》書名都要登記、出處代號都查得到、沒核對過的書一律寫「待考證」。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { BOOKS, ALIAS, bookOf, CITES, citeText, SCHOOLS, SHENSHA_SOURCE } from '../js/core/sources.js';

const walk = (d) => readdirSync(d).flatMap((f) => {
  const p = join(d, f);
  return statSync(p).isDirectory() ? walk(p) : p.endsWith('.js') ? [p] : [];
});

/**
 * 一段程式裡，不是註解的那幾行出現的《》書名，沒登記的列出來（「三命通會・論陽刃」取「・」前面、簡稱換全名）。
 * 樣板字串（含 ${…}）的書名是組出來的，另外由 citeText 的測試管。
 */
export function unregisteredBooks(source) {
  const out = [];
  for (const line of source.split('\n')) {
    if (/^\s*(\/\/|\*|\/\*)/.test(line)) continue;
    for (const m of line.matchAll(/《([^》]{1,24})》/g)) {
      if (m[1].includes('${')) continue;
      if (!bookOf(m[1])) out.push(m[1]);
    }
  }
  return out;
}

test('出處表 L4：js/ 底下所有不是註解的字串，出現的《》書名都在 BOOKS 裡（畫面上看得到的書名都查得到出處紀錄）', () => {
  const files = walk('js');
  assert.ok(files.length > 100, '要掃到整個 js/');
  const bad = files.flatMap((f) => unregisteredBooks(readFileSync(f, 'utf8')).map((b) => `${f}：《${b}》`));
  assert.deepEqual(bad, []);
  // 掃描本身要抓得到：一個沒登記的書名一定要被列出來，註解裡的不算
  assert.deepEqual(unregisteredBooks("const s = '依《不存在的書》卷一';"), ['不存在的書']);
  assert.deepEqual(unregisteredBooks('// 參考《不存在的書》'), []);
  assert.deepEqual(unregisteredBooks("h('p', { text: '《三命通會・論陽刃》、《全書》、《易經》' })"), []);
});

test('出處表 L4：書名正規化——篇名、簡稱都對到登記的書，沒登記的回 null', () => {
  assert.equal(bookOf('三命通會・論陽刃'), '三命通會');
  assert.equal(bookOf('梅花易數·衰旺論'), '梅花易數');
  assert.equal(bookOf('全書'), '紫微斗數全書');
  assert.equal(bookOf('協紀辨方書'), '欽定協紀辨方書');
  assert.equal(bookOf('易經'), '周易');
  assert.equal(bookOf('淵海子平'), null);
  assert.equal(bookOf(''), null);
  for (const [short, full] of Object.entries(ALIAS)) assert.ok(Object.hasOwn(BOOKS, full), `${short} → ${full} 要登記`);
  for (const [name, b] of Object.entries(BOOKS)) {
    assert.equal(typeof b.verified, 'boolean', name);
    assert.ok(b.system && b.log && b.log.length > 10, `${name} 要寫系統和查證紀錄（或為什麼還沒查證）`);
  }
});

test('出處表 L4：沒逐字核對過的書寫「待考證」、坊間做法寫明沒有古籍出處；代號查不到回空字串', () => {
  assert.equal(citeText('shensha:羊刃'), '《三命通會》卷五〈論陽刃〉');
  assert.equal(citeText('shensha:白虎'), '《欽定協紀辨方書》卷三白虎條');
  // 紫微斗數全書：引文和算法比對過，但沒記錄對的是哪一個版本，所以畫面寫待考證
  assert.equal(BOOKS.紫微斗數全書.verified, false);
  assert.equal(citeText('shensha:紅鸞'), '《紫微斗數全書》卷二〈安紅鸞天喜訣〉（待考證）');
  assert.equal(citeText('ziwei:閏月'), '《紫微斗數全書》安身命的閏月規則（待考證）');
  assert.equal(citeText('shensha:白虎坊間'), '坊間多數農民曆的排法（沒有古籍出處）');
  // 文昌硬規則（.claude/rules/wenchang.md 第 4 條）：坊間表不能說成出自《三命通會》
  assert.equal(citeText('wenchang:坊間'), '坊間通行的文昌表（古籍出處待考證）');
  assert.match(CITES['wenchang:坊間'].note, /待考證/);
  assert.equal(citeText('不存在的代號'), '');
  for (const [id, c] of Object.entries(CITES)) {
    assert.ok(c.book === null || Object.hasOwn(BOOKS, c.book), `${id} 的書要登記`);
    assert.ok(c.part && c.note, `${id} 要寫卷篇和說明`);
    const t = citeText(id);
    if (c.book && !BOOKS[c.book].verified) assert.match(t, /（待考證）$/, id);
    if (c.book && BOOKS[c.book].verified) assert.doesNotMatch(t, /待考證/, id);
  }
  // 神煞出處搬到這裡以後，每一種神煞都還查得到
  for (const k of Object.keys(SHENSHA_SOURCE)) assert.equal(CITES[`shensha:${k}`].note, SHENSHA_SOURCE[k], k);
});

test('出處表 L1：程式裡寫死的出處代號（cite: \'…\'）都在 CITES；流派名稱不重複', () => {
  const ids = walk('js').flatMap((f) => [...readFileSync(f, 'utf8').matchAll(/\bcite: '([^']+)'/g)].map((m) => [f, m[1]]));
  assert.ok(ids.length >= 4, '交叉分析至少寫了文昌、紅鸞、天喜、閏月四個');
  for (const [f, id] of ids) assert.ok(Object.hasOwn(CITES, id), `${f}：${id} 沒登記`);
  const names = Object.values(SCHOOLS);
  assert.equal(new Set(names).size, names.length, '兩個流派代號用了同一個名稱，第二層會分不出來');
  for (const n of names) assert.ok(n && !/undefined|null/.test(n), n);
});
