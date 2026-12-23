// 名詞白話（js/core/glossary.js）：從一段話裡認出術語，給「名詞白話」那顆按鈕用。離線可跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { termsIn, TERMS } from '../js/core/glossary.js';

const names = (text) => termsIn(text).map((x) => x.term);

test('「今天喜神在西北」裡的「天喜」不是桃花星的天喜：主卡不會因此多一顆「名詞白話」', () => {
  // 「天」前面是今、明、昨、這、那、每、當、幾、整時，它和前面那個字才是一個詞
  for (const t of ['今天喜神在西北、財神在正東，談事情往這兩邊去。', '明天喜事多。', '這天喜神在正南。', '每天喜歡走路。']) assert.deepEqual(names(t), [], t);
  // 天喜本身照認；同一段話裡兩種都有時，只認真的那一個
  assert.deepEqual(names('流年逢天喜，宜結婚。'), ['流年', '天喜']);
  assert.deepEqual(names('今天喜神在西北；命帶天喜。'), ['天喜']);
});

test('每一個會自動標出來的術語，單獨出現時都認得到，也都有白話', () => {
  assert.ok(TERMS.length > 60, `只有 ${TERMS.length} 個術語`);
  for (const t of TERMS) {
    const found = termsIn(`命盤裡有${t}。`);
    assert.ok(found.length >= 1 && found.every((x) => x.text), t);
  }
});
