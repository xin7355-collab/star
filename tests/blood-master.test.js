// 血型老師卡（V2 第 5 輪 5C，L5）：這個血型的人怎麼用優點、要注意什麼、遇到難事怎麼辦。離線可跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BLOOD_TYPES, bloodFor } from '../js/core/blood.js';
import { bloodMaster } from '../js/core/blood-master.js';
import { SCHOOLS, CITES, basisText } from '../js/core/sources.js';
import { lintMaster } from './helpers/copy-lint.js';
import { totMaster } from './helpers/tot.js';

const LIVES = ['tot', 'young', 'work', 'old'];

test('血型老師卡：四種血型 × 學齡前、上學的孩子、大人、長輩都過口吻與用語檢查，十六張沒有一句重複', () => {
  const said = [];
  for (const type of BLOOD_TYPES) {
    for (const life of LIVES) {
      const m = bloodMaster(type, life);
      assert.deepEqual(lintMaster(m), [], `${type} ${life}`);
      assert.equal(m.points.length, 3);
      said.push(m.verdict, m.closing);
      // 依據照 blood.js 的說法，沒有多下別的結論
      const b = bloodFor(type, life);
      assert.ok(m.points[0].because.includes(b.strengths) && m.points[1].because.includes(b.watch) && m.points[2].because.includes(b.stress));
    }
  }
  assert.equal(new Set(said).size, said.length);
});

test('血型老師卡：學齡前不講上學的事，孩子不講工作賺錢，長輩不叫人去衝；沒有這個血型回傳 null；限制寫明研究不支持', () => {
  for (const type of BLOOD_TYPES) {
    const text = (life) => { const m = bloodMaster(type, life); return [m.verdict, m.closing, ...m.points.flatMap((p) => [p.claim, p.so])].join(''); };
    for (const life of ['tot', 'young']) assert.doesNotMatch(text(life), /工作|上司|主管|升遷|賺|存款|客戶/, `${type} ${life}`);
    assert.deepEqual(totMaster(bloodMaster(type, 'tot')), [], type);
    assert.doesNotMatch(text('old'), /升遷|主管|客戶|拿下|加班/, type);
  }
  assert.equal(bloodMaster('', 'work'), null);
  assert.equal(bloodMaster('Rh', 'work'), null);
  const { basis } = bloodMaster('A', 'work');
  for (const k of basis.schools) assert.ok(Object.hasOwn(SCHOOLS, k), k);
  for (const k of basis.cites) assert.ok(Object.hasOwn(CITES, k), k);
  assert.match(basisText(basis).limits[0], /沒有找到血型和個性的關聯/);
  assert.deepEqual(basisText(basis).dates, []);
});
