// 文案稽核的術語規則：卡片上有沒有用白話解釋過某個術語（哪些字算術語由 js/core/glossary.js 的 termsIn 決定）。
import { ALIAS } from '../js/core/glossary.js';

/**
 * 這張卡有沒有解釋過這個術語：名詞白話裡的「術語：…」、括號接白話「食傷（才華、表達）」、
 * 或「代表／就是／指的是／也就是」這種下定義的寫法。「財星是你的喜用」這種「是」不算定義。
 */
export function hasGloss(text, term) {
  const forms = [term, ...Object.entries(ALIAS).filter(([, v]) => v === term).map(([k]) => k), ALIAS[term]].filter(Boolean);
  return forms.some((t) => {
    const e = t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(^|[\\s。；])${e}：`).test(text)
      || new RegExp(`${e}（[^）]{2,40}）`).test(text)
      || new RegExp(`${e}(代表|就是|指的是|的意思是|，也就是|＝)`).test(text);
  });
}
