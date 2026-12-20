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
  assert.deepEqual(brief(nature(p, 'research')), { count: 2, bases: 2, sources: ['八字：偏印格', '紫微：官祿宮借對宮巨門'] });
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
  assert.deepEqual(brief(nature(kid, 'research')), { count: 1, bases: 2, sources: ['紫微：官祿宮借對宮天機、天梁'] });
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
  assert.equal(say(nature(kid, 'research')), '紫微：官祿宮借對宮天機、天梁都指向研究分析型，只有一家說到，先不下結論');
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
        assert.ok(R[k - 1].weight > R[k].weight || (R[k - 1].weight === R[k].weight && R[k - 1].bases >= R[k].bases), `${who}：排序 ${R[k - 1].label}、${R[k].label}`);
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

// V2 B6：工作頁的紫微只拿官祿宮主星投票，依據也只寫那一宮；判斷工作要連三方四正和生年、大限、流年三層四化一起看。
// 先只在依據加一行，投票照舊（改投票會動到上面幾條的天賦判斷，要不要改等使用者決定）
test('工作依據：紫微多一行官祿宮三方四正，列出生年、大限、流年四化落在哪裡；投票照舊只看官祿宮主星（V2 B6）', () => {
  const me = person(mk(1990, 8, 15, 6, 20), '男', 'O');
  const zw = me.career.points.filter((p) => p.system === '紫微').map((p) => p.text);
  assert.equal(zw.length, 3, zw.join('\n'));
  assert.equal(zw[2], '官祿宮三方四正（官祿、夫妻、財帛、命宮）吉凶參半。落在這四宮的四化，生年：太陽化祿在夫妻、太陰化科在財帛、天同化忌在財帛；大限（田宅，癸干）：巨門化權在夫妻、太陰化科在財帛；流年（丙午）：天同化祿在財帛、天機化權在命宮。');
  // 「各系統怎麼說（依據）」看得到這一行
  const m = workFitReport({ career: me.career, pool: [], name: '王小明' });
  assert.ok(m.why.some((w) => w.text.startsWith('紫微：官祿宮三方四正（官祿、夫妻、財帛、命宮）')), JSON.stringify(m.why));
  // 不投票：每一型的票都不是從三方四正來的，紫微的票照舊只有官祿宮借對宮的太陽、巨門
  for (const n of me.career.ranked) assert.ok(n.sources.every((s) => !s.includes('三方四正')), n.label);
  const zwVotes = me.career.ranked.flatMap((n) => n.sources).filter((s) => s.startsWith('紫微'));
  assert.ok(zwVotes.length && zwVotes.every((s) => /^紫微：官祿宮借對宮(太陽|巨門|太陽、巨門)$/.test(s)), zwVotes.join('、'));
  // 童限（2023-01-17 16:00 女孩）沒有大限那一段；1945-02-02 07:00 的阿嬤生年四化沒有落在這四宮，照實寫「沒有」
  const girl = person(mk(2023, 1, 17, 16), '女').career.points.find((p) => p.text.startsWith('官祿宮三方四正')).text;
  assert.doesNotMatch(girl, /大限/);
  assert.match(girl, /；流年（丙午）：/);
  const gran = person(mk(1945, 2, 2, 7), '女').career.points.find((p) => p.text.startsWith('官祿宮三方四正')).text;
  assert.match(gran, /。落在這四宮的四化，生年：沒有；大限（僕役，丙干）：天同化祿在官祿、天機化權在財帛；/);
});
