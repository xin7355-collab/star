// 找功能（#232）：打「大運」「農民曆」找到要去的那一段。比對是純函式，在這裡測；
// 點了真的到得了、看得到，由 tests/e2e 逐筆點過。離線可跑。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { FEATURES, findFeatures } from '../js/core/find-index.js';
import { SHENGXIAO } from '../js/core/calendar.js';
import { TOPIC_LIST } from '../js/core/topics-texts.js';

const names = (q, max) => findFeatures(q, max).map((f) => f.name);
const src = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
// 畫面程式要在瀏覽器跑，這裡讀原始碼對清單：工具、分頁、占卜面板改名或刪掉時，這裡會紅
const listIn = (text, start, re) => {
  const from = text.indexOf(start);
  assert.ok(from >= 0, `找不到 ${start}`);
  return [...text.slice(from, text.indexOf('];', from)).matchAll(re)].map((m) => m[1]);
};
const TOOLS = listIn(src('js/views/destiny.js'), 'const TOOLS = [', /id: '([\w-]+)'/g);
const VIEWS = listIn(src('js/app.js'), 'const VIEWS = [', /'([\w-]+)'/g);
const UNITS = listIn(src('js/views/today.js'), 'const UNITS = [', /value: '([\w-]+)'/g);
const PANELS = listIn(src('js/views/oracle.js'), 'const PANELS = [', /value: '([\w-]+)'/g);

test('使用者舉的例子：「大運」到八字的大運，「農民曆」到運勢的農民曆', () => {
  const [dayun] = findFeatures('大運');
  assert.equal(dayun.name, '大運');
  assert.deepEqual(dayun.go, { tool: 'bazi', focus: 'bazi-dayun' });
  const [almanac] = findFeatures('農民曆');
  assert.equal(almanac.name, '農民曆');
  assert.deepEqual(almanac.go, { view: 'today', focus: 'almanac' });
  // 別的叫法也找得到
  assert.equal(names('黃曆')[0], '農民曆');
  assert.equal(names('水逆')[0], '近期提醒');
  assert.equal(names('財位')[0], '開運佈置');
});

test('排序：完全一樣 > 開頭一樣 > 包含；同分照清單順序（工具總覽排在細項前面）', () => {
  // 「財運」是財運專題的說法（完全一樣），偏財運只是包含
  assert.deepEqual(names('財運').slice(0, 2), ['財運（正財、偏財）', '偏財運與幸運號碼']);
  // 「紫微」：紫微命盤（說法完全一樣）排第一，細項照清單順序
  assert.deepEqual(names('紫微'), ['紫微命盤', '紫微格局', '大限', '紫微流年流月']);
  // 每一筆用自己的名字都排第一（不會被別筆蓋過去）；每個說法都找得到自己那一筆
  for (const f of FEATURES) {
    assert.equal(findFeatures(f.name)[0], f, f.name);
    for (const k of f.keys) assert.ok(findFeatures(k).includes(f), `${f.name}：${k}`);
  }
});

test('打一句話也找得到：「我的大運」「今年財運如何」「O型血」', () => {
  assert.deepEqual(names('我的大運'), ['大運']);
  assert.equal(names('今年財運如何')[0], '財運（正財、偏財）');
  assert.equal(names('O型血')[0], '血型');
});

test('屬什麼生肖：大家會打的說法（「我不是屬兔嗎」）都帶到命盤的排盤設定', () => {
  for (const q of ['我不是屬兔嗎', '生肖', '生肖不對', '我屬什麼', '屬相', '立春換年', '派別', '中州派', '子時換日', '真太陽時', ...SHENGXIAO.map((a) => `屬${a}`)]) {
    assert.deepEqual(findFeatures(q)[0]?.go, { view: 'destiny', focus: 'chart-settings' }, q);
  }
});

test('全形半形、大小寫、空白、標點都不算；函式庫的簡轉繁對照查得到的字也算', () => {
  assert.equal(names('ＭＢＴＩ')[0], '興趣與性格測驗');
  assert.equal(names('ab 型')[0], '血型');
  assert.equal(names('ＡＢ型')[0], '血型');
  assert.equal(names('　大 運 ')[0], '大運');
  assert.equal(names('「大運」')[0], '大運');
  assert.equal(names('大运')[0], '大運');
  assert.equal(names('塔罗')[0], '塔羅');
});

test('空的、只有標點、找不到的：回空陣列（畫面會說找不到、請換個說法）', () => {
  assert.deepEqual(findFeatures(''), []);
  assert.deepEqual(findFeatures(undefined), []);
  assert.deepEqual(findFeatures('  ，。 '), []);
  assert.deepEqual(findFeatures('量子力學'), []);
  assert.deepEqual(findFeatures('xyz'), []);
});

test('最多 max 筆（預設 6）；要算總數時可以拿全部', () => {
  assert.equal(findFeatures('運').length, 6);
  assert.ok(findFeatures('運', 99).length > 6);
  assert.equal(findFeatures('運', 2).length, 2);
});

test('清單本身：名字不重複；要去的工具、分頁、專題、面板、期間都是現有的；每個 focus 都是畫面上的 id', () => {
  assert.equal(new Set(FEATURES.map((f) => f.name)).size, FEATURES.length);
  const views = readdirSync(new URL('../js/views/', import.meta.url)).filter((f) => f.endsWith('.js')).map((f) => src(`js/views/${f}`)).join('\n');
  for (const f of FEATURES) {
    assert.ok(f.name && f.where && Array.isArray(f.keys), f.name);
    const g = f.go;
    assert.ok(!!g.tool !== !!g.view, `${f.name}：tool 和 view 要剛好一個`);
    if (g.tool) {
      assert.ok(TOOLS.includes(g.tool), `${f.name}：沒有工具 ${g.tool}`);
      assert.ok(f.where.startsWith('命盤'), `${f.name}：命盤的工具 where 要寫命盤`);
    } else assert.ok(VIEWS.includes(g.view), `${f.name}：沒有分頁 ${g.view}`);
    if (g.topic) assert.ok(g.tool === 'topics' && TOPIC_LIST.some((t) => t.id === g.topic), `${f.name}：專題 ${g.topic}`);
    if (g.panel) assert.ok(g.view === 'oracle' && PANELS.includes(g.panel), `${f.name}：面板 ${g.panel}`);
    if (g.unit) assert.ok(g.view === 'today' && UNITS.includes(g.unit), `${f.name}：期間 ${g.unit}`);
    // 挑日子那三張卡用同一個 card(id, …) 做（pick-day.js），其他寫 id: '…'
    if (g.focus) assert.ok(views.includes(`id: '${g.focus}'`) || views.includes(`card('${g.focus}', `), `${f.name}：畫面上沒有 id「${g.focus}」`);
  }
  // 19 個工具都找得到（工具格裡有的，找功能不能漏）
  for (const t of TOOLS) assert.ok(FEATURES.some((f) => f.go.tool === t), `工具 ${t} 沒有收進找功能`);
  for (const p of PANELS) assert.ok(FEATURES.some((f) => f.go.panel === p), `占卜 ${p} 沒有收進找功能`);
  assert.deepEqual(UNITS, ['day', 'month', 'year']);
  for (const u of UNITS) assert.ok(FEATURES.some((f) => f.go.unit === u), `運勢的 ${u} 沒有收進找功能`);
});

test('命盤的工具：每個工具剛好在一組裡、都有按鈕上的短名（工具格和下拉選單都照 TOOL_GROUPS 畫，漏掉的工具會兩邊都找不到）', () => {
  const text = src('js/views/destiny.js');
  const grouped = listIn(text, 'const TOOL_GROUPS = [', /'([a-z]+)'/g);
  assert.equal(TOOLS.length, 19);
  assert.deepEqual([...grouped].sort(), [...TOOLS].sort());
  const from = text.indexOf('const TOOL_SHORT = {');
  const short = [...text.slice(from, text.indexOf('};', from)).matchAll(/(\w+): '/g)].map((m) => m[1]);
  assert.deepEqual([...short].sort(), [...TOOLS].sort());
});
