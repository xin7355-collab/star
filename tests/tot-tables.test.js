// 學齡前（未滿 6 歲）的字，逐張表直接讀。
// tests/tot.test.js 看的是各頁最後顯示的字：某一張表漏寫學齡前、虛構的那幾個人又剛好沒輪到那一格，就看不出來。
// 2027-01-02 把表輪流拿掉學齡前那一份驗過：那邊用到的 86 張只有 31 張會變紅，這裡 103 張每一張都會。
// 同一天看到函式覆蓋率從 99.6% 掉到 98.4%：會帶名字的 90 幾句是函式，這裡以前只讀它的原始碼、沒有呼叫，欄位名打錯字會印出
// 「undefined」也不會紅。所以會帶名字的真的呼叫一次；不在表裡的（獨立的常數、「tot ? …」）讀原始碼逐句看。
// 需要 Node 22.15 以上（module.registerHooks；CI 用 22 的最新版）。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { readdirSync, readFileSync } from 'node:fs';
import { transform } from 'esbuild';
import { totBad, totQuotes } from './helpers/tot.js';

const SPY = new URL('./helpers/age-spy.js', import.meta.url).href;
const CORE = new URL('../js/core/', import.meta.url);
// 要在載入任何核心檔之前換：表是載入時就做好的
registerHooks({
  resolve(specifier, context, next) {
    return specifier.endsWith('/age.js') && context.parentURL !== SPY ? { url: SPY, format: 'module', shortCircuit: true } : next(specifier, context);
  },
});
const FILES = readdirSync(CORE).filter((f) => f.endsWith('.js') && f !== 'age.js' && readFileSync(new URL(f, CORE), 'utf8').includes('withTot('));
for (const f of FILES) await import(new URL(f, CORE).href);
const { TABLES } = await import(SPY);

/** 表裡每一句字：字串，或會帶名字、年份的函式（要看字就 String()，樣板字寫在原始碼裡） */
function leaves(x, path = []) {
  if (typeof x === 'string' || typeof x === 'function') return [[path.join('.'), x]];
  if (x instanceof Map) return [...x].flatMap(([k, v]) => leaves(v, [...path, k]));
  if (!x || typeof x !== 'object' || x instanceof RegExp) return [];
  return Object.entries(x).flatMap(([k, v]) => leaves(v, [...path, k]));
}
/** 一張表裡每一個有 young 的地方（可能在裡面好幾層），回傳那一層補上的 tot */
function totsOf(x, path = []) {
  if (!x || typeof x !== 'object' || x instanceof Map || x instanceof RegExp) return [];
  const here = 'young' in x ? [[path, x.tot]] : [];
  return [...here, ...Object.entries(x).filter(([k]) => k !== 'tot' && k !== 'young').flatMap(([k, v]) => totsOf(v, [...path, k]))];
}

/**
 * 上學那一份沒有上學用語、但講法還是給大孩子的表（「把一兩個強項做深」「沒把握的先跟家人商量」）：
 * 漏寫學齡前不會撞到下面那條的禁用詞，所以每張表點名一句。
 */
const OWN_WORDS = [ // [在哪個檔, 是哪張表, 那一句]
  ['blood', '血型的性格', '先陪著做第一步，做不下去就換個玩法再試。'],
  ['blood', '兩種血型的相處', '都愛帶頭：合得來時很熱鬧，意見不同時互不相讓；輪流當帶頭的。'],
  ['career', '工作運的土星', '土星在事業宮：學得慢、要多練幾次，不催、不比較'],
  ['lifeline-texts', '時間軸那一年好壞都有', '好壞都有：順的事照做，沒把握的先緩一緩。'],
  ['master-texts', '流年老師卡好壞都有', '順的事照做，沒把握的先放一放。'],
  ['master-texts', '生命靈數「工作與未來方向」的說明', '長大適合做什麼、現在陪著玩什麼'],
  ['master-texts', '八字日主的養法', '大江要流動，靜不下來，每天留活動的時間'],
  ['master-texts', '這十年怎麼做', '身體、作息顧好，家人多陪伴：這十年打的底，是下一步大運的本錢。'],
  ['master-texts', '換大運那一年', '前先把身體和作息顧好。'],
  ['master-texts', '大運起伏不大', '大運起伏不大：不靠衝刺靠累積，一步一步來。'],
  ['master-texts', '格局的白話', '踏實、喜歡照順序來'],
  ['master-texts', '格局有缺', '先讓孩子多試，喜歡哪一樣再慢慢加；缺的靠環境和家人的引導補。'],
  ['name-master', '姓名總格', '今天鬧一點沒關係，明天又是新的一天。'],
  ['people-texts', '五種人的名稱', '看${P}表演、替${P}拍手的人'],
  ['people-texts', '看別人時的叮嚀', '${P}最需要的那種人，遇到了就多請來陪${P}。'],
  ['people-texts', '你是哪一種人的叮嚀', '有空就抱抱${P}：有你在${P}身邊，${P}就安心。'],
  ['people-texts', '沒有盲點時', '照上面五種人的說法，平常多陪著就好'],
  ['reading-texts', '壓力一大時的樣子', '東西不肯放手'],
  ['reading-texts', '紫微命宮主星', '個性直接、說做就做；心裡的感受說不出來，鬧的時候多抱一下。'],
  ['reading-texts', '紫微主星關鍵字', '細膩、黏家人、怕吵'],
  ['solar-return-texts', '回歸盤的行星', '要多花一點時間，慢慢來、不催。'],
  ['timing-life', '流日數', '收尾的日子，不急著開始新的安排'],
  ['ziwei-pattern', '火貪、鈴貪', '學東西常是一下子就會；來得快也去得快，會了還是多玩幾次。'],
];

/** 沿用上學那一份、但學齡前不會顯示的格子：要寫為什麼不會顯示 */
const NOT_SHOWN = {
  'core/master-texts.js 印|讀書的底子和長輩的提攜': '「當成主要的武器」那一句學齡前另外寫（ASSET_SO_TOT），不讀這張表',
  'core/master-texts.js 比劫|朋友和同學': '同上',
  'core/lifeline-texts.js jupiter|木星回歸（每 12 年一次）：機會與好運的新循環，適合學新東西、參加營隊或比賽、交新朋友。': '第一次木星回歸在 11、12 歲（lifeline.js 從 10 歲才算）',
  'core/topics-texts.js study.now|想參加的檢定、比賽今年就報名：拼一下就有。': '考試專題的叮嚀學齡前用自己的一組（TOT_TOPIC.study.closing）',
};

test('每一張年紀表的學齡前那一份，逐句都沒有上學、存錢、上班的事，也沒有對小小孩不安全的做法', () => {
  assert.ok(TABLES.length > 100, `讀到 ${TABLES.length} 張表（換掉 age.js 沒有成功？）`);
  const bad = [];
  const used = new Set();
  let n = 0;
  for (const { at, table } of TABLES) {
    for (const [path, tot] of totsOf(table)) {
      assert.ok(tot !== undefined, `${at} ${path.join('.')} 有上學的孩子、沒有學齡前`);
      for (const [q, x] of leaves(tot)) {
        n += 1;
        const text = String(x);
        const word = totBad(text);
        if (!word) continue;
        const key = `${at.replace(/:.*$/, '')} ${q}|${text}`;
        if (NOT_SHOWN[key]) used.add(key);
        else bad.push(`${at} ${[...path, q].filter(Boolean).join('.')}〔${word}〕${text}`);
      }
    }
  }
  assert.ok(n > 1400, `讀到 ${n} 句`);
  assert.deepEqual(bad, [], '這幾格漏寫學齡前的講法（或寫了學齡前用不上的事）');
  // 例外不留過期的：那一格改好了就把例外拿掉
  assert.deepEqual(Object.keys(NOT_SHOWN).filter((k) => !used.has(k)), [], '這幾條例外已經用不到');
});

test('上學那一份講法太大的表，學齡前各有自己的話', () => {
  // 照檔名分開看：格局的白話在 master-texts.js、geju.js 各有一份，字一樣，只有一份漏寫也要抓得到
  const words = (file) => TABLES.filter(({ at }) => at.startsWith(`core/${file}.js:`)).flatMap(({ table }) => totsOf(table).flatMap(([, tot]) => leaves(tot).map(([, x]) => String(x))));
  assert.deepEqual(OWN_WORDS.filter(([file, , text]) => !words(file).some((t) => t.includes(text))).map(([file, name, text]) => `${file} ${name}：${text}`), []);
});

/** 讀到沒給的欄位就丟錯：欄位名打錯字，平常只會默默在句子裡印出「undefined」 */
const strict = (o) => new Proxy(o, { get(t, k) { if (typeof k === 'string' && !(k in t)) throw new Error(`沒有「${k}」這個欄位`); return t[k]; } });
/** 參數名 → 呼叫端實際會傳的東西。新的參數名不在這裡會紅：看呼叫端傳什麼，補一個進來 */
const ARGS = {
  W: '小芽', P: '小芽', Y: '2028 年（2 歲）', y: '2028 年（2 歲）', both: true, span: '這幾年', d: '東', animal: '豬', at: '命宮', fire: '火星',
  list: '專業服務、收租', age: 18, from: '2044（18 歲）', n: strict({ key: 'create', name: '創作', edge: '點子多' }),
};
/** o：綜合解讀老師叮嚀收到的那一包（synthesis.js 的 synthClosing）；今年還早、快過完 × 有沒有要小心的事 */
const CLOSE_ARGS = [true, false].flatMap((late) => ['', '身體先顧好'].map((guard) => strict({ guard, late, now: late ? '過年前' : '今年', Y: ARGS.Y, under50: true })));
const paramsOf = (f) => String(f).split('=>')[0].replace(/[()]/g, '').split(',').map((x) => x.trim()).filter(Boolean);

test('會帶名字、年份的句子真的呼叫一次：沒有缺字、欄位名沒打錯，套進去之後的字也合用', () => {
  const bad = [];
  let n = 0;
  for (const { at, table } of TABLES) {
    for (const [path, tot] of totsOf(table)) {
      for (const [q, f] of leaves(tot).filter(([, x]) => typeof x === 'function')) {
        const names = paramsOf(f);
        const where = `${at} ${[...path, q].filter(Boolean).join('.')}`;
        const missing = names.filter((k) => k !== 'o' && !(k in ARGS));
        if (missing.length) { bad.push(`${where}：ARGS 沒有「${missing.join('、')}」的樣本`); continue; }
        for (const o of names.includes('o') ? CLOSE_ARGS : [null]) {
          n += 1;
          try {
            const said = leaves(f(...names.map((k) => (k === 'o' ? o : ARGS[k])))).map(([, x]) => String(x));
            if (!said.length) bad.push(`${where}：沒有回傳字`);
            for (const t of said) if (!t || /undefined|NaN|null|\[object|=>/.test(t) || totBad(t)) bad.push(`${where}〔${totBad(t) || '缺字'}〕${t}`);
          } catch (e) { bad.push(`${where}：${e.message}`); }
        }
      }
    }
  }
  assert.ok(n > 120, `只呼叫了 ${n} 次`);
  assert.deepEqual(bad, []);
});

/** 對照用的原名：畫面顯示的是換過的那一個（「見長輩」），或整項拿掉 */
const ORIGINAL_NAMES = ['見重要的人（面試、客戶、主管）', '報到、面試'];

test('不在年紀表裡的學齡前字（獨立的常數、「tot ? …」、直接寫的「tot: …」）也逐句沒有上學、上班、不安全的事', async () => {
  const bad = [];
  const names = new Set();
  let n = 0;
  for (const dir of ['core', 'views', 'ui']) {
    const url = new URL(`../js/${dir}/`, import.meta.url);
    for (const f of readdirSync(url).filter((x) => x.endsWith('.js'))) {
      const { code } = await transform(readFileSync(new URL(f, url), 'utf8'), { legalComments: 'none', charset: 'utf8' });
      for (const [name, text] of totQuotes(code)) {
        n += 1;
        names.add(`${f} ${name}`);
        if (totBad(text) && !ORIGINAL_NAMES.includes(text)) bad.push(`${dir}/${f} ${name}〔${totBad(text)}〕${text}`);
      }
    }
  }
  assert.ok(n > 1800, `只讀到 ${n} 句`);
  // 三種寫法都讀得到：獨立的常數、行內判斷、直接寫的 tot:（奇門半夜那一句不在年紀表裡）
  for (const k of ['qimen-master.js CLOSE_TOT', 'maya-master.js 行內', 'qimen-master.js tot:']) assert.ok(names.has(k), `讀不到 ${k}`);
  assert.deepEqual(bad, []);
});

test('讀原始碼的小工具：只讀學齡前那一段，不會把後面大人的字一起算進來', () => {
  const read = (src) => totQuotes(src).map(([, t]) => t);
  assert.deepEqual(read('const A_TOT = { x: "睡飽", y: (w) => `${w ? "抱抱" : "陪玩"}就好` }; const B = { x: "考試" };'), ['睡飽', '${w ? "抱抱" : "陪玩"}就好']);
  assert.deepEqual(read('const t = tot ? a ? "睡飽" : "陪玩" : young ? "考試" : "上班";'), ['睡飽', '陪玩']);
  assert.deepEqual(read('say(life === "tot" ? ["睡飽", b] : ["考試"], "上班");'), ['睡飽']);
  assert.deepEqual(read('const M = { work: "上班", tot: ["睡飽", "陪玩"], young: "考試" };'), ['睡飽', '陪玩']);
  assert.deepEqual(read('const KID_TOTAL = { young: "考試" }; const x = total ? "上班" : "加班";'), []);
});
