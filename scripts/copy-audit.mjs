// 文案稽核（介面健檢的一部分）：用真的瀏覽器打開每一頁、每個命盤工具、每個專題，把每張卡的字抓下來，
// 找三種「看了還是不懂」的寫法。
//
// 使用者回饋（2026-11-29，人生專題 → 財運的截圖）：「敘述都沒有講清楚，感覺在唸標題，反而還要看依據裡面才會講；
// 不止是這裡，把 App 都找出來。」
//
//   A 唸標題：摺疊標題、小標底下第一句只是把標題的字再說一次（沒有新的資訊）。
//   B 結論和依據重複：老師解盤的結論一行，和「依據」裡某一行講的幾乎一樣——結論沒講原因，或依據沒有多講。
//   C 術語沒白話：結論或依據裡出現命理術語，整張卡都沒有用白話解釋它是什麼（卡片的「看不懂的名詞」算有解釋）。
//   D 壞掉的字：undefined、null、NaN、[object Object] 出現在畫面上。
//   E 老師口吻：老師解盤的斷語、重點用了猜測語（可能、或許…）、App 腔（各系統、分數…）、解說算法（看每一年…）
//     或「老師看你的…：」開場（2026-12-12 使用者：「要像真的算命老師…專業、明確、簡單」；規則在 copy-rules.mjs）。
//   F 看得到的老師字有術語：斷語、每一點的結論和「怎麼做」、「老師說」白話段落用了忌神、身強、相位、化忌這類術語
//     （2026-12-13 使用者：「算的過程術語太專業了…平時我要的是老師說的結果」；術語只能在「為什麼」和推算過程裡）。
//   G 老師叮嚀重講看得到的話：叮嚀緊接在總結、三行結論（標題和「怎麼做」）下面，逐字重講 6 個字以上（「」裡的名稱不算）就是同一件事連看兩遍
//     （2026-12-13 截圖：紫微叮嚀「虛歲 34–43 歲這 10 年走順運」緊接在「現在這十年（虛歲 34–43 歲）是順的十年」下面）。
//   H 叮嚀再判一次看得到的年份：換句話說的重講。叮嚀的同一個子句裡有斷語、三行結論寫過的年份（「今年」算今年），
//     又下了好壞的判斷（旺、順、平穩…）。叮嚀只講做法（2026-12-13 截圖：「今年財運就旺」接在「2026（36 歲）財運最旺」後面）。
//   I 斷語重講三行結論：斷語緊接著就是三行結論，斷語逐字重講某一行的標題或「怎麼做」6 個字以上（「」裡的字照算：
//     「你是「主動熱烈型」」也是重講），同一句話一打開就連看兩遍。斷語講總評，三行結論講細節（2026-12-15：
//     生命靈數斷語就是第一行結論、紫微斷語把三行標題接起來、健康斷語和第三行列同一串年份）。
//   J 對不上命盤：老師寫「2027 丁未年是正財年」「命宮借對宮的天機」，這個人的命盤不是這樣（V2 第 6 輪 6H；怎麼比在 chart-facts.mjs）。
//     認得出來的寫法才核對，所以另外記核對了幾件：改了寫法、認不出來，件數會掉，低於 FACTS_MIN 也算問題。
//
// 用法：node scripts/copy-audit.mjs              印出摘要；全部的卡片文字和問題寫到 test-results/copy-audit.json
//       node scripts/copy-audit.mjs --fail       有任何問題就以失敗結束（給 CI 用）
// 只在本機跑：資料是寫死的範例人物，不連外。
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { hasGloss, jargonIn, voiceProblems, restated, restatedYear, mixedSchools } from './copy-rules.mjs';
import { chartOf, checkFacts } from './chart-facts.mjs';
import { termsIn } from '../js/core/glossary.js';
import { QUESTIONS, scoreQuiz, itemsOf } from '../js/core/quiz.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUT = `${ROOT}test-results`;
const hex = (n) => n.toString(16).padStart(16, '0');
const raw = (year, month, day, time) => ({ calendar: 'solar', era: 'ad', year, month, day, leap: false, knowTime: !!time, time: time || '', placeId: 'taipei', lat: null, lon: null, tz: 'Asia/Taipei', fold: null, solar: null });
const answers = QUESTIONS.map(() => 4);
for (const i of itemsOf('ri', 'I')) answers[i] = 5;
for (const i of itemsOf('b5', 'C')) answers[i] = QUESTIONS[i].r ? 2 : 5;
// 五種常見的人：有時間的男生（範例盤）、有時間的女生、不知道出生時間的長輩、學齡前的孩子、上學的孩子
const PEOPLE = [
  { id: `p-${hex(1)}`, name: '我', fullName: '王小明', gender: '男', bloodType: 'O', self: true, createdAt: '2026-11-24T00:00:00.000Z', raw: raw(1990, 8, 15, '06:20'), quiz: scoreQuiz(answers, '2026-11-20') },
  // 姊姊有存掌紋（和 design-qa 同一組）：掌紋的老師卡才有字可以稽核
  { id: `p-${hex(2)}`, name: '姊姊', fullName: '王小美', gender: '女', bloodType: 'A', relation: 'sibling', createdAt: '2026-11-24T00:00:00.000Z', raw: raw(1985, 1, 1, '10:00'),
    palm: { school: 'gender', dominant: '', right: { simian: 'half', life: 'double', head: 'fork', start: 'apart', heart: 'long-curve', fate: 'broken', shape: 'long-long', thick: 'thin' }, left: { simian: 'full', life: 'short', fate: 'none', shape: 'square-short', thick: 'thick' } } },
  { id: `p-${hex(3)}`, name: '爸爸', fullName: '王大同', gender: '男', bloodType: 'B', relation: 'parent', createdAt: '2026-11-24T00:00:00.000Z', raw: raw(1958, 3, 9, '') },
  // 學齡前（9 個月大）另有一套講給照顧的大人聽的講法（2027-01-02）；選了想看的工作，選項卡和「大人先知道的事」才有字可以稽核
  { id: `p-${hex(5)}`, name: '小芽', fullName: '王小芽', gender: '女', bloodType: 'A', relation: 'child', createdAt: '2026-11-24T00:00:00.000Z', raw: raw(2026, 2, 10, '10:00'), career: { targets: ['ai_eng', 'nurse', 'lawyer'], priority: 'income' } },
  // 孩子（6 歲）的專題、工作方向、我需要的人、卡片第一段都換孩子的講法（12/15）：這些字也要過口吻和術語的檢查。
  // 放最後：PEOPLE[1] 是配對用的，樂透、配對的孩子那幾張看的是最後一位
  { id: `p-${hex(4)}`, name: '小寶', fullName: '王小寶', gender: '男', relation: 'child', createdAt: '2026-11-24T00:00:00.000Z', raw: raw(2020, 5, 5, '10:00') },
];

const TODAY = { y: 2026, m: 11, d: 29 }; // 稽核固定的「今天」：瀏覽器的時鐘和 J 類的命盤用同一天

async function server() {
  const proc = spawn(process.execPath, [`${ROOT}scripts/serve.mjs`, '0'], { stdio: ['ignore', 'pipe', 'inherit'] });
  // 稽核中途當掉（例如等某個畫面逾時）也要關掉伺服器：以前它留著、佔住輸出，接在後面的 `| tail` 一直等不到結束
  process.on('exit', () => proc.kill());
  const url = await new Promise((resolve) => proc.stdout.on('data', (d) => { const m = String(d).match(/http:\/\/127\.0\.0\.1:\d+\//); if (m) resolve(m[0]); }));
  return { url, stop: () => proc.kill() };
}

/** 畫面上目前這一頁的每張卡：標題、結論（一行一句）、依據、每個小標或摺疊標題和它底下的第一段 */
function grab(viewId) {
  const root = document.querySelector(`#view-${viewId}`);
  const clean = (t) => (t || '').replace(/\s+/g, ' ').trim();
  const cards = [];
  for (const card of root.querySelectorAll('section.card, .master-inline')) {
    if (!card.getClientRects().length) continue;
    const title = clean((card.querySelector('h2') || {}).textContent);
    const v = card.querySelector(':scope > .master-verdict, :scope .master-verdict');
    const verdict = v && v.closest('section.card, .master-inline') === card ? v.innerText.split('\n').map(clean).filter(Boolean) : [];
    const why = [...card.querySelectorAll('ul.reasons > li')].filter((li) => li.closest('section.card, .master-inline') === card).map((li) => clean(li.textContent));
    const sections = [];
    for (const d of card.querySelectorAll('details')) {
      if (d.closest('section.card, .master-inline') !== card) continue;
      const s = d.querySelector(':scope > summary');
      if (!s) continue;
      const body = [...d.children].filter((c) => c !== s).map((c) => clean(c.textContent)).join(' ');
      sections.push({ head: clean(s.textContent), body: body.slice(0, 400) });
    }
    for (const h3 of card.querySelectorAll('h3')) {
      if (h3.closest('section.card, .master-inline') !== card) continue;
      const next = h3.nextElementSibling;
      sections.push({ head: clean(h3.textContent), body: next ? clean(next.textContent).slice(0, 400) : '' });
    }
    // 老師解盤的重點（結論＋為什麼＋怎麼做）和每張卡自動列的名詞白話
    const points = [...card.querySelectorAll('ol.points > li')].filter((li) => li.closest('section.card, .master-inline') === card)
      .map((li) => ({ claim: clean((li.querySelector('.pt-claim') || {}).textContent), lines: [...li.querySelectorAll('.pt-line')].map((x) => clean(x.textContent)) }));
    // 「老師說」的白話段落（運勢、解惑）：總結一句＋每一段
    // 老師叮嚀（老師卡最後一句）也是看得到的老師字，和「老師說」段落一起檢查口吻和術語
    // 孩子的專題斷語上面那一行（年份為什麼從 18 歲起，#topic-lead）、工作總評的升官年那一行（#job-promo-line）也是看得到的老師字
    const story = [...card.querySelectorAll('.story-lead, .story-p, .master-close, #topic-lead, #job-promo-line')].filter((p) => p.closest('section.card, .master-inline') === card).map((p) => clean(p.textContent));
    // 三行結論的標題、「怎麼做」和老師叮嚀（G、H 類用：叮嚀緊接在三行結論下面，不能重講看得到的話；
    // 「怎麼做」也看得到——12/13 收尾 3：置產（沒有置產年）的「怎麼做」和叮嚀都有「頭期款和緩衝金備好」，只比標題抓不到）
    const sum = [...card.querySelectorAll('ol.master-sum .sum-claim')].filter((x) => x.closest('section.card, .master-inline') === card).map((x) => clean(x.textContent));
    const sumDo = [...card.querySelectorAll('ol.master-sum .sum-do')].filter((x) => x.closest('section.card, .master-inline') === card).map((x) => clean(x.textContent).replace(/^怎麼做\s*/, ''));
    const closeEl = [...card.querySelectorAll('.master-close')].find((x) => x.closest('section.card, .master-inline') === card);
    const close = closeEl ? clean(closeEl.textContent).replace(/^老師叮嚀\s*/, '') : '';
    // 「搭配看」每一項的說明（按鈕旁那行字）：在「看完整解讀」外面，也是看得到的老師字
    const combos = [...card.querySelectorAll('ul.combos > li')].filter((li) => li.closest('section.card, .master-inline') === card)
      .map((li) => clean([...li.children].filter((c) => c.tagName !== 'BUTTON').map((c) => c.textContent).join(' ')));
    const gl = card.querySelector(':scope > .gloss-panel, .gloss-foot > .gloss-panel');
    const glossary = gl ? [...gl.querySelectorAll('dt')].map((dt) => clean(dt.textContent)) : [];
    // year：畫面上的「今年」（稽核把時鐘固定住，用頁面的時鐘才對得上卡片寫的年份）
    cards.push({ title, verdict, why, points, sum, sumDo, close, story, combos, glossary, sections, year: new Date().getFullYear(), text: clean(card.innerText).slice(0, 12000) });
  }
  return cards;
}

const settle = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
// 一直打開到沒有收著的摺疊為止：打開才做卡的摺疊（運勢的推算過程）做好以後，卡裡又有新的、收著的摺疊（「看完整解讀」「偏財指數的依據」）。
// 以前只打開一次，第一個人的這幾段永遠抓不到（卡片的 innerText 不含收著的字，「壞掉的字」就沒檢查到），
// 後面的人看卡做得快不快，時有時無（第四十三輪）。打開 OPEN_ROUNDS 輪以後還有收著的，就直接失敗並列出是哪幾個，不默默少稽核。
// 本來就沒有收著的，也照樣整輪走完（等兩個畫面更新）才抓：名詞白話是下一個畫面更新才重算的（js/ui/glossary-ui.js），
// 宅盤選完坐向馬上抓，抓到的名詞白話還是舊的，「五黃」就被算成沒解釋
const OPEN_ROUNDS = 5;
const stillClosed = () => [...document.querySelectorAll('details')].filter((d) => !d.open && !d.closest('[hidden]'))
  .map((d) => ((d.querySelector(':scope > summary') || {}).textContent || d.id || '沒有標題').replace(/\s+/g, ' ').trim());
async function openAll(page) {
  for (let round = 1; ; round += 1) {
    await page.evaluate(() => document.querySelectorAll('details').forEach((d) => { if (!d.closest('[hidden]')) d.open = true; }));
    // 打開才做卡的摺疊（js/ui/fold.js 的 lazyFold）：等卡做好才抓字，不然抓不到裡面的卡、還照樣 0 件。
    // 做不出來（data-lazy="failed"）直接失敗，不默默少稽核 7 張卡
    await page.waitForFunction(() => [...document.querySelectorAll('details[data-lazy]')]
      .every((d) => !d.open || d.closest('[hidden]') || d.dataset.lazy === 'done' || d.dataset.lazy === 'failed'), null, { timeout: 20000 });
    const failed = await page.evaluate(() => [...document.querySelectorAll('details[data-lazy="failed"]')].filter((d) => !d.closest('[hidden]')).map((d) => d.id));
    if (failed.length) throw new Error(`文案稽核：${failed.join('、')} 打開後卡沒做出來，抓不到裡面的字`);
    await settle(page);
    const closed = await page.evaluate(stillClosed);
    if (!closed.length) return;
    if (round === OPEN_ROUNDS) throw new Error(`文案稽核：打開 ${OPEN_ROUNDS} 輪以後還有收著的摺疊（${closed.join('、')}），抓不到裡面的字`);
  }
}

/** 運勢「挑日子」裡的卡：不管上面看今天、這個月還是今年都一樣 */
const PICK_CARDS = ['想做的事挑哪天', '近期提醒', '農民曆與時辰吉凶'];

async function crawl() {
  const { url, stop } = await server();
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'zh-TW', timezoneId: 'Asia/Taipei', reducedMotion: 'reduce' });
  await ctx.addInitScript((people) => {
    if (!localStorage.getItem('star.v1.people')) {
      localStorage.setItem('star.v1.people', JSON.stringify(people));
      localStorage.setItem('star.v1.settings', JSON.stringify({ activeId: people[0].id, sect: 1, solarTime: 'standard' }));
    }
  }, PEOPLE);
  const page = await ctx.newPage();
  await page.clock.setFixedTime(new Date(Date.UTC(TODAY.y, TODAY.m - 1, TODAY.d, 2))); // 台北早上 10 點
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(url);
  const shots = [];
  const take = async (where, viewId) => { await openAll(page); for (const c of await page.evaluate(grab, viewId)) shots.push({ where, ...c }); };
  const tab = async (v) => { await page.locator(`.tabbar [data-view="${v}"]`).click(); await page.waitForTimeout(250); };
  for (const p of PEOPLE) {
    await tab('today');
    await page.locator('#who').selectOption(p.id).catch(() => {});
    await page.waitForSelector('#view-today section.card');
    await take(`${p.name}｜今天`, 'today');
    // 這個月、今年：挑日子那三張卡不分期間，上面抓過了；抓完切回「今天」，下一個人才從一樣的畫面開始
    for (const label of ['這個月', '今年', '今天']) {
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.locator('#view-today .seg label', { hasText: label }).click();
      await page.waitForSelector(`#fold-${{ 這個月: 'month', 今年: 'year', 今天: 'today' }[label]}`);
      if (label === '今天') break;
      await openAll(page);
      for (const c of await page.evaluate(grab, 'today')) if (!PICK_CARDS.includes(c.title)) shots.push({ where: `${p.name}｜${label}`, ...c });
    }
    await tab('destiny');
    const sel = page.locator('#view-destiny').getByRole('combobox', { name: '選擇命理工具' });
    const tools = await sel.locator('option').evaluateAll((os) => os.map((o) => [o.value, o.textContent]));
    for (const [id, label] of tools) {
      await sel.selectOption(id);
      await page.waitForFunction(() => !document.querySelector('#view-destiny .destiny-out .loader'), null, { timeout: 30000 });
      await settle(page);
      if (id === 'topics') {
        const ts = page.locator('#topic-intro').getByRole('combobox', { name: '選擇專題' });
        for (const [tid, tl] of await ts.locator('option').evaluateAll((os) => os.map((o) => [o.value, o.textContent]))) {
          await ts.selectOption(tid);
          await settle(page);
          await take(`${p.name}｜命盤｜${label}｜${tl}`, 'destiny');
        }
      } else await take(`${p.name}｜命盤｜${label}`, 'destiny');
      // 宅盤要填好坐向和入住年才有格局和建議：只抓宅盤卡的字，抓完清掉（坐向、入住年是整支手機共用的，下一個人才從一樣的畫面開始）
      if (id === 'fengshui' && (await page.locator('#fs-house').count())) {
        const house = page.locator('#fs-house');
        await house.getByRole('combobox', { name: '坐向' }).selectOption('子');
        await house.getByRole('combobox', { name: '入住年' }).selectOption('2010');
        await page.waitForSelector('#fs-house .xk-grid');
        await openAll(page);
        for (const c of await page.evaluate(grab, 'destiny')) if (c.title === '宅盤（玄空飛星）') shots.push({ where: `${p.name}｜命盤｜${label}｜宅盤`, ...c });
        await house.getByRole('button', { name: '清除坐向和入住年' }).click();
      }
      // 交叉分析另外兩段（一個月、一年）的字也要抓：分類、結論都不一樣；最後切回「一天」，下一個人才從一樣的畫面開始
      if (id === 'cross' && (await page.locator('#cross-intro').count())) {
        const seg = page.locator('#cross-intro').getByRole('radiogroup', { name: '看多長的一段' });
        for (const v of ['一個月', '一年', '一天']) {
          await seg.locator('label', { hasText: v }).click();
          await settle(page);
          if (v !== '一天') await take(`${p.name}｜命盤｜${label}｜${v}`, 'destiny');
        }
      }
      // 紫微流月流日另外兩段（今天、今年）只抓這張卡的字；最後切回預設的「這個流月」，下一個人才從一樣的畫面開始
      if (id === 'ziwei' && (await page.locator('#ziwei-flow').count())) {
        const seg = page.locator('#ziwei-flow').getByRole('radiogroup', { name: '看哪一段' });
        for (const v of ['今天', '今年', '這個流月']) {
          await seg.locator('label', { hasText: v }).click();
          await settle(page);
          if (v === '這個流月') continue;
          await openAll(page);
          for (const c of await page.evaluate(grab, 'destiny')) if (c.title.endsWith('的紫微流月流日')) shots.push({ where: `${p.name}｜命盤｜${label}｜流月流日｜${v}`, ...c });
        }
      }
    }
  }
  // 占卜：解惑起一卦、配對兩個人、塔羅抽三張、樂透
  await tab('oracle');
  await page.locator('#view-oracle .seg label', { hasText: '解惑' }).click();
  await page.locator('#oracle-jiehuo').getByRole('button', { name: '起卦' }).click();
  await page.waitForSelector('#oracle-jiehuo .hexa');
  await take('占卜｜解惑', 'oracle');
  // 同一件事又問：提醒卡、第一次的結果、看過提醒還是重新起卦，三個畫面的字都抓
  const jh = page.locator('#oracle-jiehuo');
  // 精確比對：提醒卡的「還是要重新起卦」也含有「起卦」兩個字
  const castBtn = jh.getByRole('button', { name: '起卦', exact: true });
  await castBtn.click();
  await jh.getByRole('heading', { name: '這件事 24 小時內問過了' }).waitFor();
  await take('占卜｜解惑｜重複起卦提醒', 'oracle');
  await jh.getByRole('button', { name: '看第一次的完整結果' }).click();
  await jh.getByRole('heading', { name: '第一次的結果', exact: true }).waitFor();
  await take('占卜｜解惑｜第一次的結果', 'oracle');
  await jh.getByRole('button', { name: '還是要重新起卦' }).click();
  await jh.locator('p.warn', { hasText: '24 小時內第' }).waitFor();
  await take('占卜｜解惑｜看過提醒還是重新起卦', 'oracle');
  // 底下的擲銅錢、看到聽到是抓各種卦的結果卡：每一卦都當成第一次問（清掉「最近起的卦」；提醒上面抓過了）
  const firstAsk = () => page.evaluate(() => localStorage.removeItem('star.v1.jiehuoRecent'));
  // 擲銅錢：動爻數不同，讀的句子和原文依據都不同（兩個、沒有、三個、乾六爻全動），四種都抓
  await page.locator('#oracle-jiehuo .seg label', { hasText: '擲銅錢' }).click();
  for (const [label, backs, title] of [
    ['兩個動爻', [1, 2, 3, 2, 1, 0], '水火既濟 → 風雷益'],
    ['沒有動爻', [1, 1, 1, 2, 2, 2], '擲銅錢・六爻都沒動'],
    ['三個動爻', [3, 3, 3, 1, 1, 1], '乾為天 → 天地否'],
    ['六爻全動', [3, 3, 3, 3, 3, 3], '乾為天 → 坤為地'],
  ]) {
    for (const [i, n] of backs.entries()) await page.locator('#oracle-jiehuo .coin-list select').nth(i).selectOption(String(n));
    await firstAsk();
    await castBtn.click();
    // 卦名同時出現在老師解卦和收在「看起卦和排盤的過程」裡的卡：等任一張畫出來就好（收著的看不到，不能等 visible）
    await page.locator('#oracle-jiehuo .card-head', { hasText: title }).first().waitFor({ state: 'attached' });
    await take(`占卜｜解惑｜擲銅錢・${label}`, 'oracle');
  }
  // 看到聽到（外應）：後天起卦（人＋方位）有「成卦之數」的應期，先天起卦（聲音）只有卦氣，兩種都抓
  await jh.locator('.seg label', { hasText: '看到聽到' }).click();
  await jh.getByRole('combobox', { name: '你注意到的是' }).selectOption('person');
  await jh.getByRole('combobox', { name: '看到的人' }).selectOption('oldMan');
  await jh.getByRole('combobox', { name: '在你的哪個方向' }).selectOption('SE');
  await jh.getByRole('combobox', { name: '起卦時你在做什麼' }).selectOption('walk');
  await firstAsk();
  await castBtn.click();
  await jh.locator('.card-head', { hasText: '看到聽到・老先生在東南方' }).first().waitFor({ state: 'attached' });
  await take('占卜｜解惑｜看到聽到・人＋方位', 'oracle');
  await jh.getByRole('combobox', { name: '你注意到的是' }).selectOption('sound');
  await jh.getByRole('spinbutton', { name: '聽到幾聲' }).fill('1');
  await jh.getByRole('spinbutton', { name: '停一下又響了幾聲（沒有就留空）' }).fill('5');
  await firstAsk();
  await castBtn.click();
  await jh.locator('.card-head', { hasText: '看到聽到・聽到 1 聲、5 聲' }).first().waitFor({ state: 'attached' });
  await take('占卜｜解惑｜看到聽到・聲音', 'oracle');
  // 起卦紀錄：存一筆再從清單重開（take 打開過所有摺疊，紀錄這時是打開的，存了就會重畫清單）
  await jh.getByRole('button', { name: '存到紀錄' }).click();
  await jh.locator('.log-item').first().click();
  await jh.getByRole('heading', { name: '從起卦紀錄打開', exact: true }).waitFor();
  await take('占卜｜解惑｜從起卦紀錄打開', 'oracle');
  await page.locator('#view-oracle .seg label', { hasText: '配對' }).click();
  // 頁首選的是小寶：孩子不配對（2027-01-02 起），第 1 位從「我」開始、第 2 位空著。三種結果的字都要抓：
  // 情侶（另外輸入生日；以前抓的是小寶 × 姊姊，把孩子當情侶）、家人、有人未滿 18 歲
  const mv = page.locator('#oracle-match');
  await mv.locator('.seg label', { hasText: '精準' }).click();
  const pair = async (where, ready) => {
    await mv.getByRole('button', { name: '開始配對' }).click();
    await page.waitForSelector(ready);
    await settle(page);
    await take(where, 'oracle');
  };
  const birth = mv.locator('.card.person').nth(1).locator('.birth-form');
  await mv.locator('.card.person').nth(1).locator('input[inputmode="numeric"]').fill('81');
  await birth.locator('select').nth(0).selectOption('3');
  await birth.locator('select').nth(1).selectOption('9');
  await pair('占卜｜配對', '#oracle-match section.master .master-verdict');
  const second = mv.getByRole('combobox', { name: '第 2 位', exact: true });
  await second.selectOption(PEOPLE[1].id);
  await pair('占卜｜配對｜家人', '#match-not-couple');
  await second.selectOption(PEOPLE[PEOPLE.length - 1].id);
  await pair('占卜｜配對｜有孩子', '#match-minor');
  await page.locator('#view-oracle .seg label', { hasText: '塔羅' }).click();
  await page.locator('#oracle-tarot').getByRole('button', { name: '洗牌並抽牌' }).click();
  await page.waitForSelector('#tarot-result .master-verdict');
  await take('占卜｜塔羅', 'oracle');
  await page.locator('#view-oracle .seg label', { hasText: '樂透' }).click();
  // 這時頁首選的是最後一個人小寶（6 歲）：樂透不給號碼，只有說明和「看我的號碼」（2026-12-18 起）。以前在這裡等號碼球，
  // 等不到就整個稽核逾時。說明卡抓完按下去，換成「我」的號碼再抓一次；抓完換回小寶，後面「我的」和卡片照原本的畫面
  await page.waitForSelector('#lotto-young');
  await take('占卜｜樂透｜小寶', 'oracle');
  await page.locator('#lotto-young').getByRole('button', { name: '看我的號碼' }).click();
  await page.waitForSelector('#oracle-lotto .balls');
  await take('占卜｜樂透', 'oracle');
  await page.locator('#who').selectOption(PEOPLE[PEOPLE.length - 1].id);
  await tab('me');
  await take('我的', 'me');
  // 每個人的卡片（#284）：有出生時間的姊姊、沒填時間的爸爸。兩人都順的日子和十二個時辰的比較是畫面出來以後才補上的，
  // 等「計算中」都沒了（爸爸再等反過來那一段的註明）才收，不然稽核到的是還沒算完的字
  for (const p of PEOPLE.filter((x) => !x.self)) {
    const li = page.locator('#view-me ul.people > li').filter({ has: page.locator('.people-main > b', { hasText: new RegExp(`^${p.name}$`) }) });
    await li.getByRole('button', { name: /的卡片$/ }).click();
    await page.waitForSelector('#view-me .pcard .pcard-sec');
    await page.waitForFunction(() => !document.querySelector('#view-me .pcard').textContent.includes('計算中'));
    if (!p.raw.time) await page.waitForFunction(() => document.querySelector('#view-me .pcard-back-note').textContent.length > 0);
    await take(`我的｜${p.name}的卡片`, 'me');
  }
  await browser.close();
  stop();
  return { shots, errors };
}

// ── 判斷規則 ────────────────────────────────────────────────────────────

/** 兩段字的相似度：雙字組的重疊比例（中文沒有空白分詞，雙字組最穩） */
// 數字不算（年份、分數一樣不代表講的是同一件事：「2026 年整體偏順」和「2026 年只有八字提到…」）
const grams = (s) => { const t = s.replace(/[\s，。、；：！？「」（）｜—…,.;:!?()0-9]/g, ''); const out = new Set(); for (let i = 0; i < t.length - 1; i += 1) out.add(t.slice(i, i + 2)); return out; };
/** a 有多少比例是 b 已經講過的字（依據有多少只是重複結論） */
function cover(a, b) {
  const A = grams(a); const B = grams(b);
  if (A.size < 4) return 0;
  let n = 0;
  for (const g of A) if (B.has(g)) n += 1;
  return n / A.size;
}
function sim(a, b) {
  const A = grams(a); const B = grams(b);
  if (!A.size || !B.size) return 0;
  let n = 0;
  for (const g of A) if (B.has(g)) n += 1;
  return n / Math.min(A.size, B.size);
}
/** 去掉「錢從哪裡來｜」「接不接得住：」這種開頭的標籤，只比內容 */
const body = (s) => s.replace(/^[^｜：]{1,10}[｜：]/, '').replace(/^[^｜：]{1,10}[｜：]/, '');
const sentences = (s) => s.split(/(?<=[。；！？])/).map((x) => x.trim()).filter((x) => x.length >= 6);

export function analyze(cards) {
  const issues = [];
  const seen = new Set();
  const push = (x) => { const k = `${x.kind}|${x.card}|${x.text}`; if (!seen.has(k)) { seen.add(k); issues.push(x); } };
  for (const c of cards) {
    const card = `${c.where}｜${c.title}`;
    // A：標題底下第一句只是在唸標題
    for (const s of c.sections) {
      const first = sentences(s.body)[0] || s.body.slice(0, 40);
      if (first && first.length <= s.head.length + 14 && sim(s.head, first) >= 0.6) push({ kind: 'A', card, text: `「${s.head}」底下：${first}` });
    }
    // B：依據一行大半是結論講過的字（依據沒有多講）；重點的「為什麼」大半是結論的字（沒有給原因）
    for (const v of c.verdict.flatMap(sentences)) {
      for (const w of c.why) {
        const s = cover(body(w), v);
        if (s >= 0.6) push({ kind: 'B', card, text: `結論「${v}」≈ 依據「${w}」（${Math.round(s * 100)}%）` });
      }
    }
    for (const p of c.points || []) {
      const why = (p.lines[0] || '').replace(/^為什麼/, '');
      if (why && cover(why, p.claim) >= 0.5) push({ kind: 'B', card, text: `重點「${p.claim}」的為什麼只重複結論：${why}` });
    }
    // C：結論、重點、依據裡的術語，整張卡都沒有白話解釋
    const top = [...c.verdict, ...c.why, ...(c.points || []).flatMap((p) => [p.claim, ...p.lines])].join('\n');
    // 和名詞白話用同一套比對（長的先比：「流年命宮」不會再被算成「命宮」沒解釋）
    const terms = termsIn(top).map((t) => t.term).filter((t) => !(c.glossary || []).includes(t) && !hasGloss(c.text, t));
    if (terms.length) push({ kind: 'C', card, text: terms.join('、') });
    // E：老師口吻（只看老師解盤的斷語、重點和「老師說」段落；一般說明、按鈕不管）
    for (const t of [...c.verdict, ...(c.points || []).flatMap((p) => [p.claim, ...p.lines]), ...(c.story || [])]) {
      for (const v of voiceProblems(t)) push({ kind: 'E', card, text: `${v.label}「${v.hit}」：${t.slice(0, 60)}` });
    }
    // F：看得到的老師字有術語。「為什麼」那行可以有（那是依據），斷語、結論、怎麼做、白話段落不行
    for (const t of [...c.verdict, ...(c.points || []).flatMap((p) => [p.claim, ...p.lines.filter((l) => l.startsWith('怎麼做'))]), ...(c.story || []), ...(c.combos || [])]) {
      for (const j of jargonIn(t)) push({ kind: 'F', card, text: `術語「${j}」：${t.slice(0, 60)}` });
    }
    // G：老師叮嚀重講看得到的話（總結、三行結論的標題和「怎麼做」）。「」裡的名稱不算（叮嚀點名「先拚「AI 工程師」」是有意的）
    if (c.close) {
      for (const t of [c.verdict.join(''), ...(c.sum || []), ...(c.sumDo || [])]) {
        const s = restated(c.close, t);
        if (s) push({ kind: 'G', card, text: `重講「${s}」：${c.close}／${t.slice(0, 50)}` });
      }
      // H：換句話再判一次看得到的年份（「今年財運就旺」接在「2026（36 歲）財運最旺」後面），叮嚀只講做法
      const y = restatedYear(c.close, [c.verdict.join(''), ...(c.sum || []), ...(c.sumDo || [])].join('｜'), c.year || null);
      if (y) push({ kind: 'H', card, text: `再判一次「${y}」：${c.close}` });
    }
    // I：斷語重講三行結論的標題和「怎麼做」（斷語講總評，三行結論講細節）；「」裡的字照算，拿掉括號再比
    const unq = (t) => t.replace(/[「」]/g, '');
    for (const t of [...(c.sum || []), ...(c.sumDo || [])]) {
      const s = restated(unq(c.verdict.join('')), unq(t));
      if (s) push({ kind: 'I', card, text: `重講「${s}」：${c.verdict.join('').slice(0, 60)}／${t.slice(0, 50)}` });
    }
    // D：壞掉的字
    const broken = c.text.match(/.{0,12}(undefined|NaN|\[object Object\]|(?<![a-zA-Z])null(?![a-zA-Z])).{0,12}/);
    if (broken) push({ kind: 'D', card, text: broken[0] });
  }
  return issues;
}

/** J 類至少要核對到幾件（2026-12-22 四個人合計是 740 多件）。掉到這條以下＝寫法改了、認不出來，不是沒有錯 */
const FACTS_MIN = 600;
/** J：每張卡看得到的句子和「為什麼」一句一句對回這個人的命盤 */
export function factIssues(cards) {
  const charts = new Map(PEOPLE.map((p) => [p.name, chartOf({
    date: { y: p.raw.year, m: p.raw.month, d: p.raw.day }, gender: p.gender, bloodType: p.bloodType || '',
    time: p.raw.time ? { h: Number(p.raw.time.slice(0, 2)), mi: Number(p.raw.time.slice(3)) } : null,
  }, TODAY)]));
  const issues = [];
  const seen = new Set();
  let n = 0;
  for (const c of cards) {
    const [first, second = ''] = c.where.split('｜');
    const chart = charts.get(first === '我的' ? second.replace(/的卡片$/, '') : first);
    // 太陽回歸盤是另一張盤（這一年的上升，不是命盤的上升）；占卜的卡沒有寫是誰的
    if (!chart || c.title.endsWith('的太陽回歸盤')) continue;
    const o = { others: /家人關係|我需要的人|的卡片$/.test(c.where), years: /人生時間軸|未來 \d+ 年|歲起 \d+ 年/.test(c.title) };
    const lines = [...c.verdict, ...c.why, ...(c.points || []).flatMap((p) => [p.claim, ...p.lines]), ...(c.story || []), ...(c.combos || [])];
    for (const t of new Set(lines)) {
      const mixed = mixedSchools(t);
      if (mixed) issues.push({ kind: 'J', card: `${c.where}｜${c.title}`, text: mixed });
      const r = checkFacts(t, chart, o);
      n += r.n;
      for (const b of r.bad) {
        const k = `${c.title}|${b}`;
        if (!seen.has(k)) issues.push({ kind: 'J', card: `${c.where}｜${c.title}`, text: `${b}：${t.slice(0, 80)}` });
        seen.add(k);
      }
    }
  }
  if (n < FACTS_MIN) issues.push({ kind: 'J', card: '全部', text: `只核對到 ${n} 件命盤上的事，至少要 ${FACTS_MIN} 件：老師卡的寫法改了的話，chart-facts.mjs 要跟著認得` });
  return { n, issues };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { shots, errors } = await crawl();
  const facts = factIssues(shots);
  const issues = [...analyze(shots), ...facts.issues];
  mkdirSync(OUT, { recursive: true });
  writeFileSync(`${OUT}/copy-audit.json`, JSON.stringify({ cards: shots, issues, errors }, null, 1));
  const by = (k) => issues.filter((x) => x.kind === k);
  console.log(`文案稽核：${shots.length} 張卡；唸標題 ${by('A').length}、結論和依據重複 ${by('B').length}、術語沒白話 ${by('C').length} 張卡、壞掉的字 ${by('D').length}、老師口吻 ${by('E').length}、看得到的老師字有術語 ${by('F').length}、叮嚀重講看得到的話 ${by('G').length}、叮嚀再判一次看得到的年份 ${by('H').length}、斷語重講三行結論 ${by('I').length}、對不上命盤 ${by('J').length}（核對 ${facts.n} 件）`);
  if (errors.length) console.log(`頁面錯誤 ${errors.length} 個：${errors.slice(0, 3).join('；')}`);
  // G、H 以前沒列出明細（只有數字），CI 紅燈時要去翻 JSON 才知道是哪張卡
  for (const k of ['D', 'A', 'B', 'C', 'E', 'F', 'G', 'H', 'I', 'J']) for (const x of by(k).slice(0, 400)) console.log(`${k}　${x.card}\n　　${x.text}`);
  if (process.argv.includes('--fail') && (issues.length || errors.length)) process.exit(1);
}
