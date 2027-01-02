// 學齡前（未滿 6 歲）的字，逐張表直接讀。
// tests/tot.test.js 看的是各頁最後顯示的字：某一張表漏寫學齡前、虛構的那幾個人又剛好沒輪到那一格，就看不出來。
// 2027-01-02 把表輪流拿掉學齡前那一份驗過：那邊用到的 86 張只有 31 張會變紅，這裡 103 張每一張都會。
// 需要 Node 22.15 以上（module.registerHooks；CI 用 22 的最新版）。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { readdirSync, readFileSync } from 'node:fs';
import { totBad } from './helpers/tot.js';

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

/** 表裡每一句字：字串照收，會帶名字的函式看它的原始碼（樣板字就寫在裡面） */
function leaves(x, path = []) {
  if (typeof x === 'string' || typeof x === 'function') return [[path.join('.'), String(x)]];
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
      for (const [q, text] of leaves(tot)) {
        n += 1;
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
  const words = (file) => TABLES.filter(({ at }) => at.startsWith(`core/${file}.js:`)).flatMap(({ table }) => totsOf(table).flatMap(([, tot]) => leaves(tot).map(([, text]) => text)));
  assert.deepEqual(OWN_WORDS.filter(([file, , text]) => !words(file).some((t) => t.includes(text))).map(([file, name, text]) => `${file} ${name}：${text}`), []);
});
