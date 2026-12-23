// 工作頁「幾個系統」與各處依據的寫法（第二十七輪）。
// 2026-12-18 用虛構的人重現：王小明（1990/8/15 06:20 男 O 型）官祿宮沒有主星、借對宮的太陽巨門，工作頁寫
// 「公眾溝通型：4 個系統（紫微：官祿宮太陽、紫微：官祿宮巨門、占星：天頂雙子座、占星：太陽獅子座）」——同一個系統兩處指向
// 被數成兩個系統、照這個數字排名次，借來的星也寫成官祿宮自己有。掃 240 位虛構的人：同一個系統算兩次 109 位
// （照系統數重排、前幾名會變 39 位）、官祿宮借對宮沒標 41 位；綜合解讀依據裡命宮、官祿、夫妻借對宮沒標 136 處；
// 同一宮的星各寫一次宮名（「命宮天同、命宮太陰」）；「生命靈數 4都說到」數字後面直接接中文。
// 星投給哪一型照舊，只改數法和寫法。離線可跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildZiwei } from '../js/core/ziwei.js';
import { buildBazi } from '../js/core/bazi.js';
import { buildNatal } from '../js/core/natal.js';
import { buildCareer, NATURES } from '../js/core/career.js';
import { buildReading } from '../js/core/reading.js';
import { synthesize } from '../js/core/synthesis.js';
import { computeMaya } from '../js/core/maya.js';
import { lifePath } from '../js/core/numerology.js';
import { ziweiSummary } from '../js/core/ziwei-summary.js';
import { ziweiMaster } from '../js/core/master-texts.js';
import { joinParts } from '../js/core/reading-texts.js';
import { sourceList, careerPlan, careerMaster } from '../js/core/jobs.js';
import { workFitReport } from '../js/core/work-fit.js';
import { lifeAt } from '../js/core/age.js';

const TODAY = { y: 2026, m: 12, d: 18 };
const mk = (y, m, d, h, mi = 0) => ({ date: { y, m, d }, time: { h, mi }, tz: 'Asia/Taipei', place: { lon: 121.5, lat: 25.04 }, fold: null });
const MAJOR = '(?:紫微|天機|太陽|武曲|天同|廉貞|天府|太陰|貪狼|巨門|天相|天梁|七殺|破軍)';
// 同一宮名在「、」後面又寫一次（「命宮天同、命宮太陰」「官祿宮借對宮太陽、官祿宮借對宮巨門」）
const DUP = /(命宮|[^\s：、；（）]{2}宮)(?:借對宮)?[\u4e00-\u9fff]{2}、\1/;

function person(I, gender, bloodType = '') {
  const z = buildZiwei(I, { gender, at: TODAY });
  const bazi = buildBazi(I, { gender, today: TODAY });
  const natal = buildNatal(I);
  const lp = lifePath(I.date);
  const young = lifeAt(I.date.y, TODAY.y) === 'young';
  const career = buildCareer({ natal, bazi, ziwei: z, birth: I.date, bloodType, today: TODAY, lifePathNumber: lp.number ?? lp, young });
  return { I, z, bazi, natal, career, gender, bloodType };
}
const synthOf = (p, name) => synthesize(
  buildReading({ natal: p.natal, bazi: p.bazi, ziwei: p.z, birth: p.I.date, maya: computeMaya(p.I.date), today: TODAY, gender: p.gender, bloodType: p.bloodType }),
  { name, year: TODAY.y, birthYear: p.I.date.y },
);
const textsOf = (M) => [...M.points.map((x) => x.because), ...(M.singles || []).map((s) => s.text)].filter(Boolean);
const empty = (z, name) => !z.palaces.find((q) => q.name === name).major.length;
const nature = (p, key) => p.career.ranked.find((n) => n.key === key);
const brief = (n) => ({ count: n.count, bases: n.bases, sources: n.sources });

test('同一宮的星只寫一次宮名；同一個系統有兩處時，系統之間改用「；」', () => {
  assert.equal(joinParts(['命宮天同', '命宮太陰']), '命宮天同、太陰');
  assert.equal(joinParts(['官祿宮借對宮太陽', '官祿宮借對宮巨門']), '官祿宮借對宮太陽、巨門');
  assert.equal(joinParts(['夫妻宮借對宮天同', '命宮借對宮太陽']), '夫妻宮借對宮天同、命宮借對宮太陽', '不同宮各寫各的');
  assert.equal(joinParts(['天頂雙子座', '太陽獅子座']), '天頂雙子座、太陽獅子座', '不是宮名的照列');
  assert.equal(joinParts(['命宮天同', '天頂雙子座', '命宮太陰']), '命宮天同、天頂雙子座、命宮太陰', '中間隔了別的就再寫一次宮名');
  assert.equal(sourceList(['八字：偏印格', '生命靈數 7']), '八字：偏印格、生命靈數 7', '沒有合併的照舊用「、」');
  assert.equal(sourceList(['紫微：官祿宮借對宮太陽、巨門', '占星：天頂雙子座、太陽獅子座']), '紫微：官祿宮借對宮太陽、巨門；占星：天頂雙子座、太陽獅子座');
});

test('王小明：官祿宮借對宮的太陽、巨門和占星的天頂、太陽都指向公眾溝通型，是兩個系統不是四個；系統一樣多時依據多的排前面', () => {
  const p = person(mk(1990, 8, 15, 6, 20), '男', 'O');
  assert.ok(empty(p.z, '官祿'), '王小明的官祿宮沒有主星');
  assert.deepEqual(brief(nature(p, 'public')), { count: 2, bases: 4, sources: ['紫微：官祿宮借對宮太陽、巨門', '占星：天頂雙子座、太陽獅子座'] });
  assert.deepEqual(brief(nature(p, 'research')), { count: 2, bases: 4, sources: ['八字：偏印格', '紫微：官祿宮借對宮巨門、命宮天機、天梁'] });
  // 紫微另外三宮的星合起來只算一處（官祿宮為主）：研究分析型列了四顆星、算三處，排在四處都明講的公眾溝通型後面
  assert.deepEqual(['public', 'research', 'care'].map((k) => nature(p, k).spots), [4, 3, 3]);
  // 前三名都是兩個系統：四處依據的公眾溝通型排第一。業務開拓型是占星天頂＋血型 O：第二十八輪起血型只算半個，
  // 是「1 個系統＋血型」（以前算 2 個系統、和前三名並列天賦），排第四
  assert.deepEqual(p.career.ranked.slice(0, 4).map((n) => [n.key, n.count, n.blood]), [['public', 2, null], ['research', 2, null], ['care', 2, null], ['sales', 1, '血型 O 型（流行文化）']]);
  // 工作頁老師卡：只列依據、說都指向這一型，不寫「4 個依據」
  const m = workFitReport({ career: p.career, pool: [], name: '王小明' });
  assert.equal(m.points[0].because.split('。')[0], '紫微：官祿宮借對宮太陽、巨門；占星：天頂雙子座、太陽獅子座，都指向這一型');
});

test('小寶、阿傑：官祿宮借對宮的星標「借對宮」；同一個系統兩處算一個系統，老師卡照樣說「都」', () => {
  const kid = person(mk(2020, 5, 5, 10), '男');
  assert.ok(empty(kid.z, '官祿'));
  assert.deepEqual(brief(nature(kid, 'research')), { count: 1, bases: 3, sources: ['紫微：官祿宮借對宮天機、天梁、財帛宮巨門'] });
  const jay = person(mk(1988, 3, 3, 8), '男', 'B');
  assert.ok(empty(jay.z, '官祿'));
  // 第二十八輪：血型只算半個，不算進系統數和依據，另外記在 blood（以前是 3 個系統、依據裡有血型）
  assert.deepEqual(brief(nature(jay, 'create')), { count: 2, bases: 2, sources: ['紫微：官祿宮借對宮太陰', '占星：太陽雙魚座'] });
  assert.equal(nature(jay, 'create').blood, '血型 B 型（流行文化）');
  assert.ok(textsOf(synthOf(jay, '阿傑')).some((t) => t.includes('紫微（官祿宮借對宮太陰）')));
  // 工作頁深入說明（careerMaster）：合成一條的依據是兩處，說「都指向」；最後是數字的空一格。
  // 只有一個系統的那一型不算天賦（第二十九輪）：那一點改講「指向研究分析型，只有一家說到」，依據的寫法照舊
  const plan = careerPlan({ current: 'accountant', tenure: '5-10', targets: ['ai_eng'], ranked: jay.career.ranked, ys: null, years: [], age: 38 });
  const say = (n) => careerMaster(plan, [n]).points[0].because.split('。')[0];
  assert.equal(say(nature(kid, 'research')), '紫微：官祿宮借對宮天機、天梁、財帛宮巨門都指向研究分析型，只有一家說到，先不下結論');
  assert.equal(say({ ...NATURES.expert, key: 'expert', sources: ['八字：正印格', '生命靈數 7'], count: 2, bases: 2 }), '八字：正印格、生命靈數 7 都指向這一型');
  assert.equal(say({ ...NATURES.expert, key: 'expert', sources: ['生命靈數 7'], count: 1, bases: 1 }), '生命靈數 7 指向專業技術型，只有一家說到，先不下結論', '只有一個依據不說「都」');
});

test('命宮、夫妻宮借對宮：綜合解讀的依據標「借對宮」，紫微老師卡不說命宮「坐」借來的星', () => {
  const uncle = person(mk(1950, 5, 19, 9), '男', 'O');
  assert.ok(empty(uncle.z, '命宮'));
  assert.ok(textsOf(synthOf(uncle, '舅公')).some((t) => t.includes('紫微（命宮借對宮武曲）')));
  const gran = person(mk(1945, 2, 2, 7), '女');
  assert.ok(empty(gran.z, '命宮') && empty(gran.z, '夫妻'));
  assert.ok(textsOf(synthOf(gran, '阿嬤')).some((t) => t.includes('紫微（夫妻宮借對宮天同、命宮借對宮太陽）')));
  const m = ziweiMaster({ name: '舅公', summary: ziweiSummary(uncle.z), birthYear: 1950, life: 'old' });
  assert.equal(m.badge, '命宮借武曲貪狼');
  assert.match(m.points[0].because, /^命宮（[^）]+）沒有主星，借對宮的武曲、貪狼來看。/);
  // 命宮有主星的照舊
  const ming = person(mk(1990, 8, 15, 6, 20), '男', 'O');
  const own = ziweiMaster({ name: '王小明', summary: ziweiSummary(ming.z), birthYear: 1990, life: 'work' });
  assert.equal(own.badge, '命宮天機天梁');
  assert.match(own.points[0].because, /^命宮（[^）]+）坐的是天機、天梁。/);
});

test('小安：依據最後是生命靈數又直接接中文時空一格（「生命靈數 4 都說到這一點」）', () => {
  const an = person(mk(2011, 9, 9, 8), '女');
  const love = textsOf(synthOf(an, '小安')).find((t) => t.startsWith('愛的方式：'));
  assert.match(love, /生命靈數 4 都說到這一點/);
});

test('隨機 60 位虛構的人（長輩、大人、孩子）：幾個系統就是幾個系統、借對宮都有標、同宮名不重複、數字後面不直接接中文', () => {
  let seed = 20261219;
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const groups = { old: [1936, 1966], work: [1970, 2000], young: [2010, 2020] };
  const seen = { 命宮: 0, 官祿: 0, 夫妻: 0 };
  for (const [g, [a, b]] of Object.entries(groups)) {
    for (let i = 0; i < 20; i++) {
      const y = a + Math.floor(rnd() * (b - a + 1));
      const [m, d, h, gender, bt] = [1 + Math.floor(rnd() * 12), 1 + Math.floor(rnd() * 28), Math.floor(rnd() * 24), rnd() < 0.5 ? '男' : '女', ['A', 'B', 'O', 'AB'][Math.floor(rnd() * 4)]];
      const p = person(mk(y, m, d, h), gender, bt);
      const who = `${g} ${y}/${m}/${d} ${h}時`;
      const R = p.career.ranked;
      for (const n of R) {
        const systems = n.sources.map((s) => s.split(/[： ]/)[0]);
        assert.equal(new Set(systems).size, n.sources.length, `${who} ${n.label}：同一個系統合成一條 ${n.sources}`);
        assert.equal(n.count, n.sources.length, `${who} ${n.label}：幾個系統 ${n.sources}`);
        assert.ok(n.bases >= n.count, who);
        // 第二十八輪：血型不進依據、不算系統數，排序看 weight（系統數，血型也投的加 0.5）
        assert.ok(!systems.includes('血型'), `${who} ${n.label}：血型不算進依據 ${n.sources}`);
        assert.equal(n.weight, n.count + (n.blood ? 0.5 : 0), `${who} ${n.label}`);
      }
      for (let k = 1; k < R.length; k++) {
        assert.ok(R[k - 1].weight > R[k].weight || (R[k - 1].weight === R[k].weight && R[k - 1].spots >= R[k].spots), `${who}：排序 ${R[k - 1].label}、${R[k].label}`);
      }
      const guan = R.flatMap((n) => n.sources).filter((s) => s.startsWith('紫微：官祿宮'));
      for (const s of guan) assert.equal(s.startsWith('紫微：官祿宮借對宮'), empty(p.z, '官祿'), `${who}：${s}`);
      const texts = [...textsOf(synthOf(p, '他')), ...R.flatMap((n) => n.sources)];
      for (const [name, shown] of [['命宮', '命宮'], ['官祿', '官祿宮'], ['夫妻', '夫妻宮']]) {
        const borrowed = empty(p.z, name);
        if (borrowed) seen[name]++;
        const bad = borrowed ? new RegExp(`${shown}${MAJOR}`) : new RegExp(`${shown}借對宮`);
        for (const t of texts) assert.ok(!bad.test(t), `${who}：${name}${borrowed ? '沒有主星' : '有主星'}：${t}`);
      }
      for (const t of texts) {
        assert.ok(!DUP.test(t), `${who}：同宮名重複：${t}`);
        assert.ok(!/生命靈數 \d+[\u4e00-\u9fff]/.test(t), `${who}：數字後面直接接中文：${t}`);
      }
    }
  }
  // 抽到的人裡要真的有借對宮的，才驗得到
  for (const [name, n] of Object.entries(seen)) assert.ok(n >= 3, `${name}借對宮只有 ${n} 位`);
});

// V2 B6：工作頁的紫微以前只拿官祿宮主星投票，依據也只寫那一宮；看宮位要連三方四正一起看。
// 2026-12-22 使用者同意改投票：官祿宮的星（沒有主星就借對宮的）2 分，另外三宮的星 1 分；帶生年祿權科的多 1 分、化忌少 1 分；
// 最高的兩型得票，同分時官祿宮自己指向的優先，還是同分就都算
const zwOf = (p) => p.career.ranked.filter((n) => n.sources.some((s) => s.startsWith('紫微'))).map((n) => [n.key, n.sources.find((s) => s.startsWith('紫微'))]);
test('紫微這一票看官祿宮三方四正（V2 B6）：六位虛構的人手算對過', () => {
  // 三叔：官祿宮廉貞化忌（2－1）、貪狼（2），財帛宮武曲、七殺，命宮紫微、破軍。管理 1＋1＋1＝3 最高（只看官祿宮的話只有 1 分）；
  // 業務 2、創意 2、公眾 1＋1＝2 同分，變動移動也是 2 分，但官祿宮沒有星指向它（只有七殺、破軍），落選
  assert.deepEqual(zwOf(person(mk(1966, 12, 25, 10), '男')).sort(), [
    ['create', '紫微：官祿宮貪狼'], ['manage', '紫微：官祿宮廉貞、財帛宮七殺、命宮紫微'], ['public', '紫微：官祿宮廉貞、命宮紫微'], ['sales', '紫微：官祿宮貪狼']]);
  // 姑婆：官祿宮紫微、天府，對宮七殺，財帛宮廉貞、天相，命宮武曲。管理 2＋1＋1＝4；公眾 2＋1、理財 2＋1、穩定 2＋1 同分（官祿宮各一顆）都算
  assert.deepEqual(zwOf(person(mk(1948, 3, 12, 10), '女')).sort(), [
    ['finance', '紫微：官祿宮天府、命宮武曲'], ['manage', '紫微：官祿宮紫微、夫妻宮七殺、財帛宮廉貞'], ['public', '紫微：官祿宮紫微、財帛宮廉貞'], ['stable', '紫微：官祿宮天府、財帛宮天相']]);
  // 阿傑：官祿宮借對宮的天機化忌（2－1）、太陰化權（2＋1），財帛宮太陽、命宮巨門。理財、創意各 3 分，公眾 2 分落選
  assert.deepEqual(zwOf(person(mk(1988, 3, 3, 8), '男')).sort(), [['create', '紫微：官祿宮借對宮太陰'], ['finance', '紫微：官祿宮借對宮太陰']]);
  // 阿嬤：官祿宮天同、巨門，財帛宮天機。研究 2＋1＝3；助人、穩定、公眾各 2 分、都是官祿宮自己指向的，同分都算
  assert.deepEqual(zwOf(person(mk(1945, 2, 2, 7), '女')).sort(), [
    ['care', '紫微：官祿宮天同'], ['public', '紫微：官祿宮巨門'], ['research', '紫微：官祿宮巨門、財帛宮天機'], ['stable', '紫微：官祿宮天同']]);
  // 小安：官祿宮天府，對宮武曲、七殺，財帛宮天相。理財 2＋1、穩定 2＋1；天府和武曲都指向理財，票數照舊算一個系統
  assert.deepEqual(zwOf(person(mk(2011, 9, 9, 8), '女')).sort(), [['finance', '紫微：官祿宮天府、夫妻宮武曲'], ['stable', '紫微：官祿宮天府、財帛宮天相']]);
  // 王小明：官祿宮借對宮的太陽化祿（2＋1）、巨門，財帛宮天同化忌（1－1）、太陰化科，命宮天機、天梁。
  // 公眾 3＋2＝5；助人 3＋0＋1＝4、研究 2＋1＋1＝4 同分都算；穩定 0 分不投
  assert.deepEqual(zwOf(person(mk(1990, 8, 15, 6, 20), '男')).sort(), [
    ['care', '紫微：官祿宮借對宮太陽、財帛宮天同、命宮天梁'], ['public', '紫微：官祿宮借對宮太陽、巨門'], ['research', '紫微：官祿宮借對宮巨門、命宮天機、天梁']]);
});

test('官祿宮三方四正的依據一行：合起來最明顯的是哪幾型，生年、大限、流年四化落在哪裡；這十年的工作看大限四化（V2 B6）', () => {
  const me = person(mk(1990, 8, 15, 6, 20), '男', 'O');
  const zw = me.career.points.filter((p) => p.system === '紫微').map((p) => p.text);
  assert.equal(zw.length, 3, zw.join('\n'));
  assert.equal(zw[2], '官祿宮三方四正（官祿、夫妻、財帛、命宮）合起來最明顯的是公眾溝通型、助人服務型、研究分析型，吉凶參半。落在這四宮的四化，生年：太陽化祿在夫妻、太陰化科在財帛、天同化忌在財帛；大限（田宅，癸干）：巨門化權在夫妻、太陰化科在財帛；流年（丙午）：天同化祿在財帛、天機化權在命宮。');
  // 「各系統怎麼說（依據）」看得到這一行
  const m = workFitReport({ career: me.career, pool: [], name: '王小明' });
  assert.ok(m.why.some((w) => w.text.startsWith('紫微：官祿宮三方四正（官祿、夫妻、財帛、命宮）')), JSON.stringify(m.why));
  // 大限、流年四化講的是時間：不進投票，另外寫在這十年那一行
  for (const n of me.career.ranked) assert.ok(n.sources.every((s) => !/三方四正|大限|流年/.test(s)), n.label);
  assert.equal(me.career.future.decade.current.work, '這十年的化權（巨門）、化科（太陰）落在官祿宮的三方四正，工作上比較能作主；名聲好、容易遇到貴人。');
  // 童限（2023-01-17 16:00 女孩）沒有大限那一段；1945-02-02 07:00 的阿嬤生年四化沒有落在這四宮，照實寫「沒有」；孩子、長輩不講這十年的工作
  const girl = person(mk(2023, 1, 17, 16), '女').career;
  const line = (c) => c.points.find((p) => p.text.startsWith('官祿宮三方四正')).text;
  assert.doesNotMatch(line(girl), /大限/);
  assert.match(line(girl), /；流年（丙午）：/);
  assert.equal(girl.future.decade.current, null);
  const gran = person(mk(1945, 2, 2, 7), '女').career;
  assert.match(line(gran), /。落在這四宮的四化，生年：沒有；大限（僕役，丙干）：天同化祿在官祿、天機化權在財帛；/);
  assert.equal(gran.future.decade.current.work, '');
});
