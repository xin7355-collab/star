// 八字格局照年紀講（看孩子第九輪，2026-12-17）：格局卡的說明、要小心、適合工作那一行的標題（geju.js 的 gejuInfoOf），
// 八字老師卡「格局」那一點和格局有缺口的化解（master-texts.js），斷語「最需要…」後面講那個五行代表什麼。
// 重現（生日都是虛構的）：六歲的小寶（建祿格）格局卡寫「祖業與長輩的幫助通常不多，憑本事打天下」「朋友借錢、合夥分利」，
// 老師卡「主軸是靠自己、白手起家，但有缺口／先把一兩個強項做深」、斷語「最需要「水」——資源、金錢和實際成果」；
// 八十一歲的阿嬤（正官格）格局卡寫「容易得到上司和制度的信任；適合在體制裡一步步往上」「說話衝撞上司」，
// 老師卡「往「名分、規矩與責任」的方向發展，最順手」、斷語「最需要「金」——貴人、學習和長輩的支持」。
// 取格、成敗、喜忌、主軸、適合的工作、斷語的判斷都不變，上班年紀的人一字不差。離線可跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildBazi, yongShen, ganzhiTone } from '../js/core/bazi.js';
import { geju, gejuInfoOf, GEJU_INFO, GEJU_LIFE } from '../js/core/geju.js';
import { baziMaster, GEJU_SAY_LIFE } from '../js/core/master-texts.js';
import { dominantShishen } from '../js/core/reading.js';
import { DAYMASTER } from '../js/core/reading-texts.js';
import { lifeAt } from '../js/core/age.js';
import { voiceProblems } from '../scripts/copy-rules.mjs';
import { lintMaster } from './helpers/copy-lint.js';
import { totBad, totMaster } from './helpers/tot.js';

const YEAR = 2026;
const TODAY = { y: YEAR, m: 12, d: 17 };
const KINDS = Object.keys(GEJU_INFO);
// 孩子的格局說明不該出現的大人處境；長輩不在體制裡往上、不談合夥停損、不靠手藝吃飯
const KID_NO = /上司|體制|大企業|合夥|投資|停損|接案|借貸|作保|借錢|官非|祖業|大筆資金|經手|市場|社會評價|武職|外科|執法|扛風險|白紙黑字/;
const OLD_NO = /上司|在體制裡|一步步往上|長輩、老師|和長輩|合夥|接案|停損|經手大筆|武職|外科|執法|靠手藝、作品、服務吃飯|高門檻的技術|白紙黑字|扛風險/;

const baziOf = (date, time, gender) => buildBazi({ date, time, lat: 25.04, lon: 121.5, tz: 'Asia/Taipei' }, { gender, today: TODAY });
/** 畫面上的八字老師卡（destiny.js drawBazi 同一套參數） */
function card(date, time, gender, life) {
  const b = baziOf(date, time, gender);
  const ys = yongShen(b);
  const g = geju(b);
  const cur = b.yun ? b.yun.list.find((d) => d.current) : null;
  const next = cur ? b.yun.list[b.yun.list.indexOf(cur) + 1] : null;
  const m = baziMaster({
    name: '小寶', ys, gejuStatus: g ? g.status : null,
    dayun: cur ? { ganzhi: cur.ganzhi, tone: ganzhiTone(b, cur.ganzhi) } : null,
    dm: b.dayMaster, image: DAYMASTER[b.dayMaster.gan].text.split('：')[0].replace(`${b.dayMaster.gan}${b.dayMaster.wx}`, ''),
    dom: dominantShishen(b), geju: g, nextYun: next ? { ganzhi: next.ganzhi, startYear: next.startYear, tone: ganzhiTone(b, next.ganzhi) } : null,
    year: YEAR, birthYear: b.birthYear, life,
    yunList: b.yun ? b.yun.list.map((d) => ({ ganzhi: d.ganzhi, startYear: d.startYear, endYear: d.endYear, tone: ganzhiTone(b, d.ganzhi) })) : null,
  });
  return { b, g, ys, m };
}
/** 老師卡裡講格局的那一點（because 都從「以月令（出生月份那個字）的十神定格」講起） */
const gejuPoint = (m) => m.points.find((p) => p.because.startsWith('以月令'));
const gapRemedy = (m) => m.remedies.find((r) => r.title === '化解：格局有缺口');

test('格局卡的說明：學齡前、孩子、長輩每一種格局都有自己的講法，開頭「月令是…」、主軸、適合的工作、喜忌和上班年紀一樣', () => {
  for (const kind of KINDS) {
    const work = gejuInfoOf(kind, 'work');
    assert.deepEqual(work, { ...GEJU_INFO[kind], workLabel: '適合：' }, `${kind}：上班年紀照原本的說明`);
    for (const life of ['tot', 'young', 'old']) {
      const info = gejuInfoOf(kind, life);
      const label = `${kind}（${life}）`;
      for (const key of ['name', 'core', 'work', 'likes', 'fears']) assert.deepEqual(info[key], GEJU_INFO[kind][key], `${label}：${key} 不分年紀`);
      assert.equal(info.text.split('：')[0], GEJU_INFO[kind].text.split('：')[0], `${label}：開頭照原句`);
      const no = life === 'old' ? OLD_NO : KID_NO;
      for (const t of [info.text, info.caution]) {
        assert.doesNotMatch(t, no, `${label}：${t}`);
        if (life === 'tot') assert.equal(totBad(t), null, `${label}：${t}`);
        assert.deepEqual(voiceProblems(t), [], `${label}：${t}`);
        assert.doesNotMatch(t, /你/, `${label}：不寫死「你」（看別人時畫面會換名字，引號外寫主詞容易講錯人）`);
      }
    }
    // 孩子的每一種都改寫（原句全是大人的處境）；長輩只改講到上司、體制、合夥、手藝吃飯的
    assert.ok(GEJU_LIFE.young[kind].text && GEJU_LIFE.young[kind].caution, `${kind}：孩子版要有說明和要小心`);
    for (const life of ['tot', 'young']) {
      assert.match(GEJU_LIFE[life][kind].text, /從小/, `${kind}（${life}）：孩子講從小看得到的樣子`);
      // 老師卡講的天生樣子（「天生守規矩、有責任感」），格局卡的說明裡每一項都看得到：同一個孩子兩處講法一致
      for (const part of GEJU_SAY_LIFE[life][kind].split('、')) assert.ok(GEJU_LIFE[life][kind].text.includes(part), `${kind}（${life}）：格局卡說明要看得到「${part}」`);
    }
  }
  for (const life of ['tot', 'young']) assert.deepEqual(Object.keys(GEJU_SAY_LIFE[life]).sort(), [...KINDS].sort(), life);
  assert.deepEqual(Object.keys(GEJU_SAY_LIFE.old).sort(), [...KINDS].sort());
  assert.equal(gejuInfoOf('jianlu', 'young').workLabel, '將來適合：');
  assert.equal(gejuInfoOf('zhengguan', 'old').workLabel, '這一型適合的工作：');
  assert.equal(gejuInfoOf('nope', 'young'), null);
  // 長輩版沒寫的欄位照上班年紀（正財格的「對家庭與承諾負責，越穩越有」長輩也適用）
  assert.equal(gejuInfoOf('zhengcai', 'old').text, GEJU_INFO.zhengcai.text);
  // 原句真的有大人的處境（這條測試擋得到東西）
  assert.match(GEJU_INFO.jianlu.caution, KID_NO);
  assert.match(GEJU_INFO.zhengguan.text, OLD_NO);
});

test('重現的兩個人：小寶（建祿格）、阿嬤（正官格）的格局卡', () => {
  const bao = card({ y: 2020, m: 5, d: 5 }, { h: 10, mi: 0 }, '男', 'young');
  assert.equal(bao.g.kind, 'jianlu');
  const bi = gejuInfoOf(bao.g.kind, lifeAt(bao.b.birthYear, YEAR));
  assert.equal(bi.text, '月令是日主的祿位：一生的主軸在「靠自己」。從小自尊心強、有主見，自己的事自己來；能吃苦、肯練習，長大憑本事打天下，盤裡有財、官可以用，就是自立成家的好格局。');
  assert.equal(bi.caution, '比劫已經很旺，怕再遇到比劫（同學朋友來分、來比），零用錢和東西要分清楚。');
  const ma = card({ y: 1945, m: 2, d: 2 }, { h: 7, mi: 0 }, '女', 'old');
  assert.equal(ma.g.kind, 'zhengguan');
  const mi = gejuInfoOf(ma.g.kind, lifeAt(ma.b.birthYear, YEAR));
  assert.equal(mi.text, '月令是正官：一生的主軸在「名分與責任」。重紀律、守信用，做事按部就班，靠信用累積人望；晚年說話有分量。');
  assert.equal(mi.caution, '最怕「傷官見官」：話說太重、和人硬碰硬，會傷了累積一輩子的人望；有不同的意見好好說。');
  assert.equal(mi.workLabel, '這一型適合的工作：');
});

test('八字老師卡格局那一點：小寶講天生的樣子和長大往哪走，阿嬤講晚年照這個長處過；你照原句', () => {
  const bao = card({ y: 2020, m: 5, d: 5 }, { h: 10, mi: 0 }, '男', 'young').m;
  assert.equal(bao.verdict, '小寶的命要靠後天補：戊土像高山、能量足，最需要「水」（扶抑法）——資源和看得到的成果。');
  const bp = gejuPoint(bao);
  assert.equal(bp.claim, '天生有主見、自己的事自己來，但有缺口');
  assert.equal(bp.so, '先把一兩樣拿手的學紮實，缺的靠環境和家人的引導慢慢補。');
  assert.deepEqual(gapRemedy(bao).steps.slice(1), ['大運走到喜用的十年是發揮期，多學多試；走到忌神的十年把身體和讀書的底子顧好。', '專心培養一兩個強項，比樣樣都補有效。']);
  const ma = card({ y: 1945, m: 2, d: 2 }, { h: 7, mi: 0 }, '女', 'old').m;
  assert.equal(ma.verdict, '小寶的命底子不錯：壬水像大江大海、能量偏弱，最需要「金」（扶抑法）——貴人、學習和家人的照顧。');
  const mp = gejuPoint(ma);
  assert.equal(mp.claim, '主軸是名分、規矩與責任，先天條件好');
  assert.equal(mp.so, '晚年照這個長處過日子：守信用、按部就班，家人晚輩信得過。');
  // 長輩格局有缺口（64 歲的媽媽，建祿格破格）：不講「發揮期、提早準備」「把強項做深」
  const mom = card({ y: 1962, m: 11, d: 20 }, { h: 9, mi: 0 }, '女', 'old').m;
  assert.equal(gejuPoint(mom).claim, '主軸是靠自己、白手起家，但有缺口');
  assert.equal(gejuPoint(mom).so, '把拿手的事顧好，缺的部分靠家人和環境補。');
  assert.deepEqual(gapRemedy(mom).steps.slice(1), ['大運走到喜用的十年多走動、做想做的事；走到忌神的十年放慢腳步、顧好身體。', '興趣專心一兩樣，比到處補洞有效。']);
  const me = card({ y: 1990, m: 8, d: 15 }, { h: 6, mi: 20 }, '男', 'work').m;
  assert.equal(me.verdict, '小寶的命底子不錯：壬水像大江大海、能量足，最需要「火」（扶抑法）——資源、金錢和實際成果。');
  assert.equal(gejuPoint(me).claim, '主軸是專精、偏門學問與獨到見解，先天條件好');
  assert.equal(gejuPoint(me).so, '往「專精、偏門學問與獨到見解」的方向發展，最順手。');
  // 孩子成格、平常也照年紀講（15 歲的小安偏財格成格、3 歲的小豆偏印格平常）
  const an = gejuPoint(card({ y: 2011, m: 9, d: 9 }, { h: 8, mi: 0 }, '女', 'young').m);
  assert.equal(an.claim, '天生大方、人緣好、反應快，先天條件好');
  assert.equal(an.so, '從小把這一面養起來，長大往「機會、人脈與流動的財」的方向走，最順手。');
  const dou = gejuPoint(card({ y: 2023, m: 8, d: 22 }, { h: 1, mi: 0 }, '男', 'tot').m);
  assert.equal(dou.claim, '天生有自己的想法、愛自己摸索');
  assert.equal(dou.so, '從小把這一面養起來，長大順著「專精、偏門學問與獨到見解」的方向走。');
});

// 孩子（2009–2025 年生）、長輩（1930–1965 年生）各掃一批：日期、時辰錯開，十一種格局、成格破格平常都碰得到
const KIDS = Array.from({ length: 17 * 8 }, (_, i) => [{ y: 2009 + (i % 17), m: 1 + ((i * 5) % 12), d: 1 + ((i * 7) % 28) }, { h: (i * 3) % 24, mi: 0 }, i % 2 ? '女' : '男']);
const ELDERS = Array.from({ length: 36 * 4 }, (_, i) => [{ y: 1930 + (i % 36), m: 1 + ((i * 7) % 12), d: 1 + ((i * 11) % 28) }, { h: (i * 5) % 24, mi: 30 }, i % 2 ? '男' : '女']);

test('孩子（學齡前、上學的）掃一批：格局那一點講天生的樣子、不講「發展」「守成」，好壞、判斷和大人版一樣，口吻檢查都過', () => {
  const kinds = new Set();
  const lives = new Set();
  const statuses = new Set();
  let money = 0;
  for (const [date, time, gender] of KIDS) {
    const label = `${date.y}/${date.m}/${date.d} ${time.h} 時`;
    const life = lifeAt(date.y, YEAR);
    assert.ok(life === 'tot' || life === 'young', label);
    lives.add(life);
    const { b, g, ys, m } = card(date, time, gender, life);
    if (life === 'tot') assert.deepEqual(totMaster(m), [], label);
    const { m: w } = card(date, time, gender, 'work');
    assert.deepEqual(lintMaster(m, { birthYear: b.birthYear, year: YEAR }), [], label);
    assert.equal(m.verdict.split('——')[0], w.verdict.split('——')[0], `${label}：斷語的判斷不變`);
    assert.deepEqual(m.points.map((p) => p.tone), w.points.map((p) => p.tone), label);
    const p = gejuPoint(m);
    if (!p) continue;
    kinds.add(g.kind);
    statuses.add(g.status);
    assert.match(p.claim, /^天生/, `${label}：${p.claim}`);
    assert.doesNotMatch(`${p.claim}${p.so}`, /方向發展|守成|白手起家，/, `${label}：${p.so}`);
    const gap = gapRemedy(m);
    if (gap) assert.doesNotMatch(gap.steps.join(''), /守成|提早準備|補洞/, label);
    if (ys.primary && w.verdict.includes('——資源、金錢和實際成果')) {
      money += 1;
      // 可能是外格的盤（V2 A6）斷語後面接「；照外格看，反而要「X」。」，孩子版白話一樣要在
      assert.match(m.verdict, life === 'tot' ? /——固定的作息和看得到的成果(。|；照外格看，(反而|一樣)要「.」。)$/ : /——資源和看得到的成果(。|；照外格看，(反而|一樣)要「.」。)$/, label);
    }
  }
  assert.ok(kinds.size >= 9, `碰到的格局：${[...kinds].join('、')}`);
  assert.ok(['成格', '破格', '平常'].every((s) => statuses.has(s)), `碰到的成敗：${[...statuses].join('、')}`);
  assert.ok(money >= 5, `喜用是財的孩子 ${money} 個`);
  assert.deepEqual([...lives].sort(), ['tot', 'young'], '學齡前、上學的都掃到');
});

test('長輩掃一批：格局那一點講晚年照這個長處過、不講「發展」「發揮期」，好壞、判斷和大人版一樣，口吻檢查都過', () => {
  const kinds = new Set();
  const statuses = new Set();
  let elders = 0;
  for (const [date, time, gender] of ELDERS) {
    const label = `${date.y}/${date.m}/${date.d} ${time.h} 時`;
    assert.equal(lifeAt(date.y, YEAR), 'old', label);
    const { b, g, m } = card(date, time, gender, 'old');
    const { m: w } = card(date, time, gender, 'work');
    assert.deepEqual(lintMaster(m, { birthYear: b.birthYear, year: YEAR }), [], label);
    assert.equal(m.verdict.split('——')[0], w.verdict.split('——')[0], `${label}：斷語的判斷不變`);
    assert.deepEqual(m.points.map((p) => p.tone), w.points.map((p) => p.tone), label);
    const p = gejuPoint(m);
    if (!p) continue;
    kinds.add(g.kind);
    statuses.add(g.status);
    assert.doesNotMatch(p.so, /發展|發揮期|提早準備/, `${label}：${p.so}`);
    if (g.status === '成格' || g.status === '平常' || g.status === '敗中有救') assert.match(p.so, /^晚年照這個長處過日子：/, `${label}：${p.so}`);
    const gap = gapRemedy(m);
    if (gap) assert.doesNotMatch(gap.steps.join(''), /發揮期|提早準備|守成/, label);
    if (w.verdict.includes('——貴人、學習和長輩的支持')) {
      elders += 1;
      assert.match(m.verdict, /——貴人、學習和家人的照顧(。|；照外格看，(反而|一樣)要「.」。)$/, label);
    }
  }
  assert.ok(kinds.size >= 9, `碰到的格局：${[...kinds].join('、')}`);
  assert.ok(['成格', '破格', '平常'].every((s) => statuses.has(s)), `碰到的成敗：${[...statuses].join('、')}`);
  assert.ok(elders >= 5, `喜用是印的長輩 ${elders} 個`);
});

test('上班年紀一字不差：格局那一點、化解、斷語和改以前一樣', () => {
  for (let y = 1966; y <= 2008; y += 3) {
    const date = { y, m: 1 + ((y * 7) % 12), d: 1 + ((y * 5) % 27) };
    const { m } = card(date, { h: 9, mi: 0 }, y % 2 ? '男' : '女', 'work');
    const p = gejuPoint(m);
    if (p) assert.match(p.so, /方向發展|先把一兩個強項做深|順著先天的優勢走/, `${y}：${p.so}`);
    const gap = gapRemedy(m);
    if (gap) assert.deepEqual(gap.steps.slice(1), ['大運走到喜用的十年是發揮期，提早準備；走到忌神的十年以守成、學習為主。', '專心經營一兩個強項，比到處補洞有效。']);
  }
  // 沒有 kind 的舊格局資料（只有 name、status、info）照上班年紀講，不會變成「天生」開頭的空句子
  const info = GEJU_INFO.zhengguan;
  const ys = yongShen(baziOf({ y: 2020, m: 5, d: 5 }, { h: 10, mi: 0 }, '男'));
  const old = baziMaster({ ys, geju: { name: info.name, status: '成格', info }, life: 'young' });
  assert.equal(gejuPoint(old).claim, '主軸是名分、規矩與責任，先天條件好');
});
