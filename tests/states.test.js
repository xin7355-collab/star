// 狀態表（docs/qa/states.csv）：每個畫面的空白、錯誤、忙碌、停用……由哪條測試、哪段程式負責；
// 驗收對照表（docs/qa/v2-acceptance.md）：V2 每一項由哪條測試守著。
// 2026-12-22 V2 驗收時發現舊的狀態表早就過期：133 列 E2E 證據有 81 列的測試已經改名或不在，沒有任何檢查會紅，
// 簽核單卻還寫著 100%。這裡把兩張表和程式綁在一起：測試改名、檔案搬家、畫面的字改了，這條就紅，要一起改表。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (f) => readFileSync(new URL(f, root), 'utf8');

/** 每一種畫面一定要有的狀態（和 .claude/skills/design-qa/scripts/state_matrix_checker.py 同一份） */
const NEED = {
  data_view: ['loading', 'empty', 'error', 'populated', 'long_content'],
  form: ['default', 'focus_visible', 'validation_error', 'submitting', 'success', 'server_error'],
  action: ['default', 'hover', 'focus_visible', 'disabled', 'busy', 'failure'],
  control: ['default', 'hover', 'focus_visible', 'active', 'disabled'],
  media: ['loading', 'error', 'populated'],
  page: ['narrow_320', 'wide_1440', 'long_content'],
};

/** CSV 一列拆成欄位（欄位裡有逗號、引號時整格用雙引號包起來） */
function cells(line) {
  const out = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const c = line[i];
    if (quoted && c === '"' && line[i + 1] === '"') { cur += '"'; i += 1; } else if (c === '"') quoted = !quoted;
    else if (c === ',' && !quoted) { out.push(cur); cur = ''; } else cur += c;
  }
  return [...out, cur];
}

/** 測試檔裡每一條測試的名稱 */
const titlesOf = (src) => [...src.matchAll(/(?:^|\n)\s*(?:for .*)?test\(\s*(['`])((?:(?!\1)[^\\]|\\.)*)\1/g)].map((m) => m[2]);
/** 名稱是這樣開頭的有幾條：剛好 1 條才對得到（0＝改名了、不在了；2 以上＝分不出是哪一條） */
const countOf = (titles, head) => titles.filter((t) => t.startsWith(head)).length;

/** 表上對不到的列（空陣列＝都對得到）。titles：E2E 的測試名稱；qa：版面稽核的原始碼；has：檔案在不在、裡面有沒有那段字 */
function staleRows(rows, { titles, qa, has }) {
  const bad = [];
  rows.forEach(([surface, , state, status, evidence, note], i) => {
    const at = `第 ${i + 2} 列「${surface}・${state}」`;
    if (status === 'NA') {
      if (!note) bad.push(`${at}：寫不適用要講原因`);
      return;
    }
    if (status !== 'DONE') return bad.push(`${at}：還沒做完（${status}）`);
    const [, kind, what] = /^(e2e|qa|code):(.+)$/.exec(evidence) || [];
    if (kind === 'e2e') {
      const n = countOf(titles, what);
      if (n !== 1) bad.push(`${at}：E2E 名稱開頭是「${what}」的有 ${n} 條，要剛好 1 條（測試改名了？）`);
    } else if (kind === 'qa') {
      const [group, snap] = what.split(':');
      const known = snap === undefined || qa.includes(`\${prefix}${snap}\``) || qa.includes(`'${snap}'`);
      if (!['standard', 'long', 'wide'].includes(group) || !known) bad.push(`${at}：版面稽核沒有「${what}」這一張`);
    } else if (kind === 'code') {
      const [, file, text] = /^(\S+?)「(.+)」$/.exec(what) || [];
      if (!file || !has(file, text)) bad.push(`${at}：${file || what} 裡找不到「${text || ''}」`);
    } else bad.push(`${at}：證據要寫 e2e:、qa: 或 code:（現在是「${evidence}」）`);
    return null;
  });
  return bad;
}

const rows = read('docs/qa/states.csv').trim().split('\n').slice(1).map(cells);
const titles = titlesOf(read('tests/e2e/app.spec.js'));
const qa = read('scripts/design-qa.cjs');
const has = (file, text) => existsSync(new URL(file, root)) && read(file).includes(text);

test('狀態表的每一列都對得到現在的測試、稽核快照或程式；不適用的有寫原因', () => {
  assert.ok(titles.length > 200, `只讀到 ${titles.length} 條 E2E 名稱，讀法壞了`);
  assert.ok(rows.length > 250, `表只剩 ${rows.length} 列`);
  assert.deepEqual(staleRows(rows, { titles, qa, has }), []);
});

test('狀態表：每個畫面該有的狀態一種都沒漏（資料畫面要有載入中、空白、出錯；動作要有忙碌、失敗……）', () => {
  const by = new Map();
  for (const [surface, kind, state] of rows) by.set(`${surface}｜${kind}`, [...(by.get(`${surface}｜${kind}`) || []), state]);
  const missing = [...by].flatMap(([k, states]) => {
    const need = NEED[k.split('｜')[1]];
    assert.ok(need, `不認得的種類：${k}`);
    return need.filter((s) => states.filter((x) => x === s).length !== 1).map((s) => `${k}：${s}`);
  });
  assert.deepEqual(missing, []);
  // 命盤的工具、占卜四種、運勢（今天、這個月、今年、挑日子）、我的都要在表上：新增一大塊畫面時一起補
  for (const s of ['運勢', '運勢的這個月、今年', '挑日子（擇日、近期提醒、農民曆）', '命盤的 18 個工具', '解惑的結果', '塔羅的結果', '配對的結果', '樂透的結果', '名單與「我的」']) {
    assert.ok(by.has(`${s}｜data_view`), `表上少了「${s}」`);
  }
});

test('狀態表檢查本身：改名的測試、不存在的快照、搬走的檔案、沒寫原因的不適用都抓得到', () => {
  const T = { titles: ['運勢：綜合指數', '運勢：朗讀'], qa: 'snap(page, `${prefix}today`, w); snap(page, \'empty-me\', w)', has: (f, t) => f === 'js/a.js' && t === '有字' };
  const row = (status, evidence, note = '') => ['某畫面', 'data_view', 'error', status, evidence, note];
  const bad = (r) => staleRows([r], T).length;
  assert.equal(bad(row('DONE', 'e2e:運勢：綜合')), 0);
  assert.equal(bad(row('DONE', 'e2e:運勢：')), 1, '開頭一樣的有兩條，分不出是哪一條');
  assert.equal(bad(row('DONE', 'e2e:以前的名字')), 1);
  assert.equal(bad(row('DONE', 'qa:long:today')), 0);
  assert.equal(bad(row('DONE', 'qa:standard:empty-me')), 0);
  assert.equal(bad(row('DONE', 'qa:wide')), 0);
  assert.equal(bad(row('DONE', 'qa:long:nope')), 1);
  assert.equal(bad(row('DONE', 'code:js/a.js「有字」')), 0);
  assert.equal(bad(row('DONE', 'code:js/a.js「沒有這個字」')), 1);
  assert.equal(bad(row('DONE', '各測試都有看')), 1);
  assert.equal(bad(row('NA', '')), 1);
  assert.equal(bad(row('NA', '', '同步的')), 0);
  assert.equal(bad(row('PARTIAL', 'e2e:運勢：綜合')), 1);
  assert.deepEqual(cells('a,"b,「c」","d ""e"" f",'), ['a', 'b,「c」', 'd "e" f', '']);
});

test('驗收對照表的每個代號都剛好對到一條真的測試；做到了的每一項都有寫由誰守著', () => {
  const md = read('docs/qa/v2-acceptance.md');
  const [done, left] = md.split('\n## 六、沒做的');
  assert.ok(left, '沒做的要列在最後一節，講清楚原因');
  const bad = [];
  const table = done.split('\n').filter((l) => /^\| /.test(l) && !/^\| (項目|---)/.test(l));
  assert.ok(table.length >= 60, `對照表只剩 ${table.length} 項`);
  for (const line of table) {
    const [, item, proof] = line.split(' | ').length > 1 ? /^\| (.+?) \| (.+) \|$/.exec(line) || [] : [];
    const codes = [...(proof || '').matchAll(/`([^`]+)`/g)].map((m) => m[1]);
    if (!codes.length) bad.push(`「${item || line}」沒有寫由誰守著`);
    for (const c of codes) {
      const [, kind, rest] = /^(unit|e2e):(.+)$/.exec(c) || [];
      if (kind === 'e2e') {
        if (countOf(titles, rest) !== 1) bad.push(`「${item}」：E2E 名稱開頭是「${rest}」的有 ${countOf(titles, rest)} 條`);
      } else if (kind === 'unit') {
        const [, name, head] = /^([\w-]+):(.+)$/.exec(rest) || [];
        const file = `tests/${name}.test.js`;
        const n = existsSync(new URL(file, root)) ? countOf(titlesOf(read(file)), head) : 0;
        if (n !== 1) bad.push(`「${item}」：${file} 名稱開頭是「${head}」的有 ${n} 條`);
      } else if (c.startsWith('npm run ')) {
        if (!JSON.parse(read('package.json')).scripts[c.slice(8)]) bad.push(`「${item}」：沒有 ${c}`);
      } else if (!existsSync(new URL(c, root))) bad.push(`「${item}」：沒有 ${c}`);
    }
  }
  assert.deepEqual(bad, []);
});
