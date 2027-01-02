// 看別人的盤時「你」換成名字的規則（core/you-name.js）。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { callOf, youTo } from '../js/core/you-name.js';
import { GLOSSARY } from '../js/core/glossary.js';

test('看別人：指被看的人的「你」換成名字', () => {
  assert.equal(youTo('今天是甲子日，對你是「食神」：心情放鬆。', '媽媽'), '今天是甲子日，對媽媽是「食神」：心情放鬆。');
  assert.equal(youTo('你的八字身強，喜用五行是「水」', '媽媽'), '媽媽的八字身強，喜用五行是「水」');
  assert.equal(youTo('中間是你，上引導、右支持', '阿傑'), '中間是阿傑，上引導、右支持');
  assert.equal(youTo('你：KIN 12', '小寶'), '小寶：KIN 12');
});

test('看自己、沒有名字、沒有「你」：原樣回傳', () => {
  const s = '對你是「食神」';
  assert.equal(youTo(s, '你'), s);
  assert.equal(youTo(s, ''), s);
  assert.equal(youTo(s, undefined), s);
  assert.equal(youTo('今天是甲子日', '媽媽'), '今天是甲子日');
  assert.equal(youTo(undefined, '媽媽'), undefined);
});

test('「你們」「迷你」不換', () => {
  assert.equal(youTo('別人說你們不合，多半是用了這種算法', '媽媽'), '別人說你們不合，多半是用了這種算法');
  assert.equal(youTo('迷你盆栽放在你的書桌', '媽媽'), '迷你盆栽放在媽媽的書桌');
});

test('「」『』裡引用的對話不換（裡面的你是聽話的人）', () => {
  assert.equal(youTo('練習說「我想一下再回你」，你不用當場答應。', '媽媽'), '練習說「我想一下再回你」，媽媽不用當場答應。');
  assert.equal(youTo('問一句『你期待的是什麼』，再看你的反應', '小美'), '問一句『你期待的是什麼』，再看小美的反應');
  // 巢狀引號：外層關掉才算回到正文
  assert.equal(youTo('「他說『你好』之後」你再回', '阿傑'), '「他說『你好』之後」阿傑再回');
  // 只有右引號（字被拆在兩個元素裡）：不會讓後面的字都不換
  assert.equal(youTo('」你的', '阿傑'), '」阿傑的');
});

test('名詞白話看別人時讀得通：換成名字後不留引號裡的「你」（以前日主寫「代表「你自己」…看是幫媽媽還是給媽媽壓力」）', () => {
  for (const [term, text] of Object.entries(GLOSSARY)) {
    // 體卦只在占卜（解惑）出現，那裡的「你」就是拿手機問事的人，不換
    if (term === '體卦') continue;
    assert.ok(!youTo(text, '媽媽').includes('你'), `${term}：${text}`);
  }
});

test('怎麼叫這一位：App 主人和匿名是「你」、別人叫名字；未滿 6 歲看的人是大人，主人也叫名字，匿名、名字沒改過的叫「孩子」', () => {
  const me = (name) => ({ name, self: true });
  for (const life of ['young', 'work', 'old']) {
    for (const p of [me('小明'), me('我'), me('未命名'), me(''), null]) assert.equal(callOf(p, life), '你', `${life} ${p?.name}`);
    for (const p of [me('小明'), { name: '媽媽', self: false }, null]) assert.equal(callOf(p, life, true), '你', `${life} 匿名`);
    assert.equal(callOf({ name: '媽媽', self: false }, life), '媽媽');
  }
  assert.equal(callOf(me('小芽'), 'tot'), '小芽');
  assert.equal(callOf({ name: '小芽' }, 'tot'), '小芽');
  for (const p of [me('我'), me('未命名'), me(''), null]) assert.equal(callOf(p, 'tot'), '孩子', String(p?.name));
  // 匿名：不寫名字，也不叫看圖卡的大人「你」
  for (const p of [me('小芽'), me('我'), { name: '小芽' }, null]) assert.equal(callOf(p, 'tot', true), '孩子', `匿名 ${p?.name}`);
  // 名字裡有「我」的不算沒改過
  assert.equal(callOf(me('我家小芽'), 'tot'), '我家小芽');
  // 生日讀不出來（沒有年紀）：照以前叫「你」
  assert.equal(callOf(me('小芽'), undefined), '你');
});

test('要寫「你」還是名字只問一個地方（畫面用 ctx.callOf、核心用 callOf）：各頁自己看 self 決定，寶寶是主人時就會漏', () => {
  const own = [];
  for (const dir of ['', 'core/', 'views/', 'ui/']) {
    for (const f of readdirSync(new URL(`../js/${dir}`, import.meta.url)).filter((x) => x.endsWith('.js'))) {
      if (f === 'you-name.js') continue;
      for (const line of readFileSync(new URL(`../js/${dir}${f}`, import.meta.url), 'utf8').split('\n')) {
        if (/^\s*(?:\/\/|\*|\/\*)/.test(line) || !/\bself\b/.test(line)) continue;
        // 三種以前的寫法：self ? '你' : 名字、self ? '' : 名字（拿去接「未滿 18 歲」）、!self && 名字 ? 名字 : '你'
        if (/\bself\b[^?\n]*\?\s*(?:'你'|'')\s*:/.test(line) || /\bself\b[^\n]*:\s*'你'/.test(line) || /\bself\b[^?\n]*\?\s*`?[^:\n]*你/.test(line)) own.push(`${dir}${f} ${line.trim()}`);
      }
    }
  }
  // 只剩兩處不是稱呼：大人看名單時多一句「你和孩子的關係…」（畫面傳進來的是「叫不叫你」）、家人關係圖中間那一位沒有「和我的關係」
  assert.deepEqual(own, [
    "core/people-texts.js : `未滿 18 歲的孩子不列入：${names.join('、')}。${self ? '你和孩子的關係，到「我的」打開卡片看。' : ''}`);",
    "views/tool-family.js m.rel = x.self ? '' : relationLabel(x.relation, x.gender);",
  ]);
});
