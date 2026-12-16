// 看別人的盤時「你」換成名字的規則（core/you-name.js）。
import test from 'node:test';
import assert from 'node:assert/strict';
import { youTo } from '../js/core/you-name.js';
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
