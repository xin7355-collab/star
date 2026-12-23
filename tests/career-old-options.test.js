// 工作頁看六十歲以上：選項比一比、本事能去哪裡剩下的求職字（第三十五輪）。2026-12-18 用虛構的姑婆（78 歲）、
// 阿公（86 歲）、姨丈（65 歲）重現：選項卡寫「怎麼入行：先在下班時間接 1～2 個小案，案源穩定再轉全職。」
// （同一張卡的步驟才說「不用一開始就全職」）、「要補的能力」和長輩的第二步重複列、準備度寫
// 「多半要大學以上學歷：可以讀二技、在職專班或空中大學補上。」，「本事能去哪裡」叫 86 歲的阿公「再補幾項阿公會的…」。
// 核心：長輩的學歷門檻照講、準備度照算，但不叫人回去讀書；不列民間對應和搆得到的工作；擺攤、民宿的法規那一句
// 放進長輩的步驟（畫面上長輩不列怎麼入行）。大人照舊。離線可跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { careerPlan, ALL_JOBS } from '../js/core/jobs.js';
import { readinessOf } from '../js/core/work-profile.js';

const RANKED = [
  { key: 'expert', label: '專業技術型', count: 3 }, { key: 'research', label: '研究分析型', count: 2 },
  { key: 'public', label: '公眾溝通型', count: 2 }, { key: 'manage', label: '管理決策型', count: 1 },
];
const YS = { primary: '火', secondary: '木', avoid: ['金', '水'] };
const YEARS = [
  { year: 2026, level: '平', tags: ['偏財年'] }, { year: 2027, level: '順', tags: ['傷官年'] }, { year: 2028, level: '偏順', tags: ['正財年'] },
];
// 虛構的姑婆（1948 年生、今年 78 歲）和王小明（1990 年生、36 歲）：同一份填寫，只差年紀
const GUPO = { ranked: RANKED, ys: YS, years: YEARS, name: '姑婆', age: 78, birthYear: 1948, life: 'old' };
const MING = { ranked: RANKED, ys: YS, years: YEARS, name: '王小明', age: 36, birthYear: 1990, life: 'work' };
// 長輩的步驟不該出現的找工作、回學校的字
const HUNT = /入行|應徵|履歷|打工|助教|派遣|轉全職|在職|夜間部|職訓|二技|學士後|空中大學|徵才/;
const BASE_OLD = (job) => ['先用志工、兼職或顧問的方式接觸，不用一開始就全職。', `把過去的經驗帶進來：${job.skills}裡，哪些本來就會？`];
const jobs = ALL_JOBS.filter((x) => !x.status && x.id !== 'accountant');

test('長輩的步驟（全部工作逐一）：不寫入行、打工、應徵、轉全職、回學校；擺攤、民宿的法規那一句照講', () => {
  const plan = careerPlan({ ...GUPO, current: 'accountant', targets: jobs.map((x) => x.id), edu: 'hs', skills: ['office'] });
  assert.equal(plan.items.length, jobs.length);
  const law = [];
  for (const it of plan.items) {
    for (const t of it.plan) assert.doesNotMatch(t, HUNT, `${it.job.id}：${t}`);
    // 長輩的兩步一定在；其餘只會是「已經有…」「門檻比現在的工作高…」「可以考的證照…」，或從怎麼入行挑出來的法規那一句
    const base = BASE_OLD(it.job);
    assert.deepEqual(it.plan.filter((t) => base.includes(t)), base, it.job.id);
    const rest = it.plan.filter((t) => !base.includes(t) && !/^姑婆已經有：|^「[^」]+」的門檻比現在的工作高|^可以考的證照：/.test(t));
    if (rest.length) law.push([it.job.id, ...rest]);
  }
  assert.deepEqual(law.map((x) => x[0]).sort(), ['5152', '9402', 'hawker', 'stall_drink', 'stall_food', 'stall_pet']);
  const of = (id) => law.find((x) => x[0] === id).slice(1);
  assert.deepEqual(of('stall_food'), ['各縣市對攤販、食品衛生有規定，開賣前先問清楚。']);
  assert.deepEqual(of('stall_pet'), ['擺攤以用品、小魚水草為主（賣貓狗要有特定寵物業許可）。']);
  assert.deepEqual(of('5152'), ['經營民宿要先合法登記。']);
  assert.deepEqual(of('hawker'), ['沒有固定攤位，各縣市對沿街販售有規定，想穩定就往固定攤位或門市走。']);
});

test('門檻比現在的工作高：長輩講挑門檻低的方式先接觸，不寫入行、在職進修；大人照舊', () => {
  const old = careerPlan({ ...GUPO, current: '9312', targets: ['2142'] });
  assert.equal(old.items[0].plan[0], '「土木工程師」的門檻比現在的工作高（通常要相關學歷或證照）：先查清楚要哪些資格，挑門檻低的方式先接觸。');
  const adult = careerPlan({ ...MING, current: '9312', targets: ['2142'] });
  assert.equal(adult.items[0].plan[0], '「土木工程師」的入行門檻比現在高（通常要相關學歷或證照）：先查清楚要哪些資格，用在職進修、夜間部或職訓補上。');
});

test('準備度的學歷門檻（全部工作 × 四種學歷）：長輩分數、等級和大人一樣，只是不叫人回去讀書、不講徵才條件', () => {
  const ELDER = {
    '通常要研究所以上學歷。': '通常要研究所以上學歷。',
    '要相關科系的學歷才能考照（可以讀學士後、在職專班）。': '要相關科系的學歷才能考照。',
    '多半要大學以上學歷：可以讀二技、在職專班或空中大學補上。': '多半要大學以上學歷。',
  };
  let changed = 0;
  let hiring = 0;
  for (const job of jobs) {
    for (const edu of ['jh', 'hs', 'ba', 'master']) {
      const adult = readinessOf(job, { edu, skills: ['office'] });
      const old = readinessOf(job, { edu, skills: ['office'], old: true });
      assert.equal(old.pct, adult.pct, `${job.id} ${edu}`);
      assert.equal(old.level, adult.level, `${job.id} ${edu}`);
      // 寫程式、做 App 這一行的徵才條件不壓分數，長輩不講；其他門檻照講、去掉回學校的建議
      assert.deepEqual(old.gaps, adult.gaps.filter((g) => !/^徵才常寫/.test(g)).map((g) => ELDER[g]), `${job.id} ${edu}`);
      for (const g of old.gaps) assert.doesNotMatch(g, HUNT, `${job.id} ${edu}：${g}`);
      if (old.gaps.join() !== adult.gaps.join()) changed += 1;
      if (adult.gaps.some((g) => /^徵才常寫/.test(g))) hiring += 1;
    }
  }
  assert.ok(changed > 50, String(changed));
  assert.ok(hiring > 5, String(hiring));
  // 選項卡上的準備度：姑婆（高中）想做「內容創作者」「護理師」「AI 應用開發」——大人那幾句回學校的建議不出現（選項照分數排，用代碼對）
  const gapsOf = (plan) => Object.fromEntries(plan.items.map((it) => [it.job.id, it.readiness.gaps]));
  const input = { current: 'accountant', targets: ['creator', '2220', 'ai_builder'], edu: 'hs', skills: ['office'] };
  assert.deepEqual(gapsOf(careerPlan({ ...GUPO, ...input })), { creator: ['多半要大學以上學歷。'], 2220: ['要相關科系的學歷才能考照。'], ai_builder: [] });
  assert.deepEqual(gapsOf(careerPlan({ ...MING, ...input })), {
    creator: ['多半要大學以上學歷：可以讀二技、在職專班或空中大學補上。'], 2220: ['要相關科系的學歷才能考照（可以讀學士後、在職專班）。'],
    ai_builder: [],
  });
});

test('本事能去哪裡：長輩不列民間對應的工作、用現在的本事就搆得到的工作（月退那一句照樣在補充想法）；大人照舊', () => {
  const input = { current: 'mil_comm', service: 'mil', svcYears: '25', edu: 'ba', major: 'it', skills: ['office', 'programming'], certs: ['tc_soft_dev'] };
  const old = careerPlan({ ...GUPO, name: '阿伯', age: 62, birthYear: 1964, ...input });
  assert.deepEqual(old.civil, []);
  assert.deepEqual(old.ready, []);
  assert.equal(old.filled, true);
  assert.equal(old.pension.id, 'ok');
  assert.equal(old.notes[0].text, old.pension.text);
  const adult = careerPlan({ ...MING, ...input });
  assert.ok(adult.civil.length > 0);
  assert.ok(adult.ready.length > 0);
  assert.equal(adult.notes[0].text, adult.pension.text);
});
