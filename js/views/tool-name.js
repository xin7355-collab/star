// 命盤 → 姓名分析（熊崎式五格＋三才＋81 數理＋唸法＋與八字搭配）：老師先講這個名字是哪一種、要不要改（core/name-master.js），
// 五格、三才、唸法收進「看五格、三才和唸法怎麼算」；換名字看、藝名、匿名試算排在後面。
// V2 第 5 輪 5C：以前打開先是輸入框和兩顆按鈕，分數在第二屏，寫「最要緊的「代表自己」那一格順：…」，沒有講該怎麼做。
// 原本寫在 destiny.js 裡；那是第一次打開 App 就要下載的檔，姓名用到才需要，搬出來。

import { h, fill, nextId } from '../ui/dom.js';
import { cardHead } from '../ui/icons.js';
import { reveal, order, ringTo, scrollToEl } from '../ui/motion.js';
import { masterCard, pickTop } from '../ui/master.js';
import { processFold } from '../ui/fold.js';
import { announce } from '../ui/reveal.js';
import { inPlace } from '../ui/in-place.js';
import { ALT_NAME_KINDS } from '../core/records.js';
import { analyzeName, loadNameData } from '../core/name.js';
import { nameMaster } from '../core/name-master.js';
import { buildBazi } from '../core/bazi.js';
import { basisText } from '../core/sources.js';

// 匿名試算的名字：只放在這次開著的 App 記憶體裡，不存檔、不進紀錄，換人也保留（不屬於任何人）；重開 App 就清掉
const trial = { names: [], bazi: false };

export async function drawName(p, input, opts, { ctx, actions, warnCard }) {
  // 暱稱像「媽媽」不是本名；看起來像 2～4 字中文姓名才拿來預填
  const looksLikeName = /^\p{Script=Han}{2,4}$/u.test(p.name) && !/^(媽媽|爸爸|阿公|阿嬤|哥哥|姊姊|姐姐|弟弟|妹妹|老公|老婆|寶貝|兒子|女兒)$/.test(p.name);
  const nameInput = h('input', { type: 'text', maxlength: 6, value: p.fullName || (looksLikeName ? p.name : ''), 'aria-label': '姓名（含姓氏）', placeholder: '例如：王小明' });
  const surSel = h('select', { 'aria-label': '姓氏字數' }, h('option', { value: '0', text: '姓氏：自動判斷' }), h('option', { value: '1', text: '單姓（1 個字）' }), h('option', { value: '2', text: '複姓／雙姓（2 個字）' }));
  const problem = h('div', {});
  // 老師卡和摺疊排在輸入卡上面，換名字時整組換掉。外層要有 id：design-qa 只往上找 4 層組量測代號，
  // 沒有 id 時這裡的「名詞白話」和輸入卡的會組成同一個代號
  const results = h('div', { id: 'name-results' });
  const overrides = {};
  const bz = buildBazi(input, opts);
  const bazi = bz.ok ? bz : null;
  let data;
  try {
    data = await loadNameData();
  } catch {
    return warnCard('康熙筆畫資料載入失敗，請確認網路後重新開啟 App。');
  }
  const alts = p.altNames || [];
  // 看的是誰的名字：本名、藝名照種類標；不是這個人的名字（換名字看、匿名試算點進來的）講清楚照誰的年紀和八字看
  const labelOf = (name) => {
    if (name === p.fullName) return '本名';
    const alt = alts.find((a) => a.name === name);
    return alt ? alt.kind : name === p.name ? '' : `照${p.self ? '你' : p.name}的年紀和八字看`;
  };
  const teacher = (r) => {
    const m = nameMaster(r, { birthYear: input.date.y, year: opts.today.y, noHour: !input.time });
    const label = labelOf(r.fullName);
    return masterCard({
      id: 'name-master',
      sub: label ? `${r.fullName}・${label}` : r.fullName,
      badge: { text: `${r.score} 分`, cls: r.score >= 80 ? 'good' : 'alt' },
      verdict: m.verdict,
      points: m.points,
      closing: m.closing,
      basis: basisText(m.basis, opts),
      notice: r.manual.length ? h('p', { class: 'muted small', text: `「${r.manual.join('、')}」是手動填的筆畫（手動筆畫），分數照填的筆畫算，沒有和康熙筆畫資料核對。` }) : null,
      tail: actions(p, 'name', `姓名分析（${r.fullName}）`, `${r.score} 分：${m.verdict}`, { title: `${r.fullName}・姓名分析`, big: String(r.score), bigScore: r.score, bigLabel: '綜合分', lines: [m.verdict, ...pickTop(m.points).map((x) => x.claim)] }),
    });
  };
  /** go：按了按鈕才換的，結果在輸入卡上面，捲過去並唸出來；第一次打開不捲 */
  const analyze = (go = false) => {
    const r = analyzeName(nameInput.value, data, { surnameLength: Number(surSel.value), bazi, overrides });
    if (!r.ok) {
      // 上面的老師卡收掉，輸入卡留在畫面上原來的位置，錯誤和要補的筆畫就在按鈕下面
      inPlace([() => card], () => {
        fill(results);
        fill(problem, h('p', { class: 'warn', text: r.error }), r.hint ? h('p', { class: 'hint', text: r.hint }) : null, r.needStrokes ? h('div', {}, r.needStrokes.map((ch) => {
          const box = h('input', { type: 'text', inputmode: 'numeric', maxlength: 2, 'aria-label': `「${ch}」的康熙筆畫`, placeholder: `「${ch}」幾畫`, onchange: (e) => { const n = parseInt(e.target.value, 10); if (n > 0) overrides[ch] = n; } });
          return h('div', { class: 'field' }, h('span', { class: 'field-label', text: `「${ch}」的康熙筆畫` }), box);
        }), h('button', { type: 'button', class: 'btn small', text: '用這些筆畫分析', onclick: () => analyze(true) })) : null);
      });
      return;
    }
    fill(problem);
    // 五格白話、三才、唸法是推算過程：每次分析重做一個摺疊（標題清單跟著這次的名字），開關照這次打開 App 記住的
    fill(results, ...reveal([teacher(r), processFold(nameProcess(r), { key: 'name', label: '看五格、三才和唸法怎麼算', name: p.name })]));
    if (go) {
      scrollToEl(results);
      announce(`${r.fullName}，${results.querySelector('.master-verdict').textContent}`);
    }
  };
  const card = h(
    'section',
    { class: nameInput.value ? 'card' : 'card feature' },
    cardHead(h, 'pen', '姓名分析', nameInput.value ? '換一個名字看，或設成本名' : '輸入姓名，老師直接講'),
    h('div', { class: 'row2' }, h('div', { class: 'field' }, h('span', { class: 'field-label', text: '姓名' }), nameInput), h('div', { class: 'field' }, h('span', { class: 'field-label', text: '姓氏' }), surSel)),
    h('div', { class: 'actions' },
      h('button', { type: 'button', class: 'btn primary', text: '分析', onclick: () => analyze(true) }),
      h('button', {
        type: 'button',
        class: 'btn',
        text: '設為本名',
        onclick: () => {
          const v = nameInput.value.trim();
          if (!/^\p{Script=Han}{2,6}$/u.test(v)) return ctx.toast('本名請輸入 2～6 個中文字');
          const saved = ctx.savePerson({ ...p, fullName: v });
          ctx.toast(saved.ok ? '已存成本名（只在這支手機），綜合解讀會一起分析' : saved.error);
        },
      })),
    problem,
    h('p', { class: 'hint', text: '多胞胎、同生日的人，命盤可能一樣，但名字一定不同，姓名學是最能區分的一項。' }),
  );
  if (nameInput.value) analyze();

  // ── 比較表：綜合分、人格、總格、三才（分數不含八字，不同名字可以直接比；分數最高的標 ★）
  const showFull = (name) => {
    nameInput.value = name;
    surSel.value = '0';
    analyze(true);
  };
  const cmpTable = (items, { baziCol = false } = {}) => {
    const best = Math.max(...items.filter((x) => x.r.ok).map((x) => x.r.score));
    return h('div', { class: 'table-wrap' }, h('table', { class: 'compare name-cmp' },
      h('thead', {}, h('tr', {}, ['名字', '綜合分', '人格', '總格', '三才', baziCol ? '補到喜用' : null].filter(Boolean).map((t) => h('th', { scope: 'col', text: t })))),
      h('tbody', {}, items.map(({ label, name, r, tools }) => h('tr', { class: r.ok && r.score === best && items.length > 1 ? 'best' : '' },
        h('th', { scope: 'row' }, h('div', { text: name }), label ? h('div', { class: 'muted fine', text: label }) : null, tools ? h('div', { class: 'cmp-tools' }, tools) : null),
        ...(r.ok
          ? [
            h('td', { text: `${r.score}${r.score === best && items.length > 1 ? ' ★' : ''}` }),
            h('td', { text: `${r.grids.人格.value}・${r.grids.人格.gradeText}` }),
            h('td', { text: `${r.grids.總格.value}・${r.grids.總格.gradeText}` }),
            h('td', { text: `${r.sancai.elements}・${r.sancai.gradeText}` }),
            baziCol ? h('td', { text: r.bazi && r.bazi.helps.length ? r.bazi.helps.join('、') : '沒有' }) : null,
          ]
          : [h('td', { colspan: baziCol ? 5 : 4, class: 'muted small', text: '有罕用字查不到筆畫：按「看完整分析」補筆畫' })]))))));
  };

  // ── 藝名、筆名：存在這個人底下，和本名並排比較
  const kindSel = h('select', { 'aria-label': '名字種類' }, ALT_NAME_KINDS.map((k) => h('option', { value: k, text: k })));
  const altInput = h('input', { type: 'text', maxlength: 6, 'aria-label': '藝名或筆名', placeholder: '例如：王明星' });
  const saveAlts = (list, msg) => {
    const saved = ctx.savePerson({ ...p, altNames: list });
    ctx.toast(saved.ok ? msg : saved.error || '儲存失敗');
  };
  const altItems = [
    ...(p.fullName ? [{ label: '本名', name: p.fullName, r: analyzeName(p.fullName, data, { bazi }), tools: [h('button', { type: 'button', class: 'link', text: '看完整分析', onclick: () => showFull(p.fullName) })] }] : []),
    ...alts.map((a) => ({
      label: a.kind,
      name: a.name,
      r: analyzeName(a.name, data, { bazi }),
      tools: [
        h('button', { type: 'button', class: 'link', text: '看完整分析', onclick: () => showFull(a.name) }),
        h('button', { type: 'button', class: 'link', text: '移除', 'aria-label': `移除${a.kind}「${a.name}」`, onclick: () => saveAlts(alts.filter((x) => x.name !== a.name), `已移除${a.kind}「${a.name}」`) }),
      ],
    })),
  ];
  const altCard = h('section', { class: 'card' },
    cardHead(h, 'pen', '藝名、筆名', '和本名並排比較，存在這支手機'),
    alts.length ? cmpTable(altItems) : h('p', { class: 'muted', text: p.fullName ? '還沒有加藝名或筆名。加了會和本名並排比較。' : '還沒有加藝名或筆名；在上面設好本名，就能一起比較。' }),
    alts.length < 3
      ? [
        h('div', { class: 'row2' }, h('div', { class: 'field' }, h('span', { class: 'field-label', text: '種類' }), kindSel), h('div', { class: 'field' }, h('span', { class: 'field-label', text: '名字' }), altInput)),
        h('div', { class: 'actions' }, h('button', {
          type: 'button',
          class: 'btn',
          text: '加入比較',
          onclick: () => {
            const v = altInput.value.trim();
            if (!/^\p{Script=Han}{2,6}$/u.test(v)) return ctx.toast('請輸入 2～6 個中文字');
            if (v === p.fullName || alts.some((a) => a.name === v)) return ctx.toast('這個名字已經在表上了');
            saveAlts([...alts, { kind: kindSel.value, name: v }], `已加入${kindSel.value}「${v}」（只在這支手機）`);
          },
        })),
      ]
      : h('p', { class: 'hint', text: '最多 3 個；要換的話先移除一個。' }),
    h('p', { class: 'hint', text: '常被叫的名字（藝名、筆名、大家平常叫的名字）姓名學一樣可以看，分數高低參考就好。' }),
  );

  // ── 匿名試算：幫朋友看、取名時比較候選名字；不存、不進紀錄
  const trialBox = h('div', { 'aria-live': 'polite' });
  const trialInput = h('input', { type: 'text', maxlength: 6, 'aria-label': '要試算的名字', placeholder: '例如：林小雨', enterkeyhint: 'done', onkeydown: (e) => { if (e.key === 'Enter') addTrial(); } });
  const baziId = nextId('trial-bazi');
  function paintTrial() {
    const items = trial.names.map((n) => ({
      name: n,
      r: analyzeName(n, data, { bazi: trial.bazi ? bazi : null }),
      tools: [
        h('button', { type: 'button', class: 'link', text: '看完整分析', onclick: () => showFull(n) }),
        h('button', { type: 'button', class: 'link', text: '移除', 'aria-label': `移除「${n}」`, onclick: () => { trial.names = trial.names.filter((x) => x !== n); paintTrial(); } }),
      ],
    }));
    fill(trialBox, items.length ? cmpTable(items, { baziCol: trial.bazi && !!bazi }) : h('p', { class: 'muted', text: '還沒有加名字。一次可以比 6 個。' }));
  }
  function addTrial() {
    const v = trialInput.value.trim();
    if (!/^\p{Script=Han}{2,6}$/u.test(v)) return ctx.toast('請輸入 2～6 個中文字');
    if (trial.names.includes(v)) return ctx.toast('這個名字已經在表上了');
    if (trial.names.length >= 6) return ctx.toast('一次最多比 6 個，先移除一個');
    trial.names = [...trial.names, v];
    trialInput.value = '';
    paintTrial();
  }
  paintTrial();
  const trialCard = h('section', { class: 'card' },
    cardHead(h, 'pen', '匿名試算', '不儲存：幫朋友看、比較候選名字'),
    h('div', { class: 'field' }, h('span', { class: 'field-label', text: '名字（含姓氏）' }), trialInput),
    h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn', text: '加入比較', onclick: addTrial })),
    bazi ? h('label', { class: 'check', for: baziId }, h('input', { type: 'checkbox', id: baziId, checked: trial.bazi, onchange: (e) => { trial.bazi = e.target.checked; paintTrial(); } }), h('span', { text: `配合${p.name}的八字，看名字補不補得到喜用五行（取名時用）` })) : null,
    trialBox,
    h('p', { class: 'hint', text: '這裡的名字不會存檔、不會進紀錄，重新開啟 App 就清掉；分數不含八字，可以直接比較。' }),
  );
  return [results, card, altCard, trialCard];
}

/** 五格白話（名字的注音和筆畫、分數圈、五格）、三才、唸法與音律：老師怎麼看出來的，收進摺疊 */
function nameProcess(r) {
  const chars = order(r.surname.concat(r.given).map((c) => h('div', { class: 'name-char' }, h('div', { class: 'zy', text: c.zhuyin || '—' }), h('div', { class: 'hz', text: c.char }), h('div', { class: 'st', text: `${c.strokes} 畫` }))));
  const gridOrder = ['天格', '人格', '地格', '外格', '總格'];
  const ring = ringTo(h('div', { class: `score-ring ${r.score >= 80 ? 'lv-high' : r.score >= 65 ? 'lv-mid' : 'lv-low'}` }, h('b', { text: String(r.score) }), h('small', { text: '綜合' })), r.score);
  const gridCards = h('div', { class: 'grids' }, gridOrder.map((k) => h('div', { class: `grid-cell ${r.grids[k].grade}` }, h('div', { class: 'gv', text: String(r.grids[k].value) }), h('div', { class: 'gl', text: k }), h('div', { class: 'gl', text: `${r.grids[k].element}・${r.grids[k].gradeText}` }))));
  const gridDetails = h('ul', { class: 'plain' }, gridOrder.map((k) => {
    const g = r.grids[k];
    return h('li', {}, h('b', { text: `${k} ${g.value}${g.n81 !== g.value ? `（${g.n81}）` : ''}・${g.title}・${g.gradeText}` }), h('div', { class: 'muted small', text: `${g.scope}。${g.note}` }), h('div', { text: g.text }), g.disputed ? h('div', { class: 'muted small', text: '這個數各家書籍的吉凶說法不一，參考就好。' }) : null);
  }));
  return [
    h('section', { class: 'card' }, cardHead(h, 'book', '五格白話', '人格最重要，天格由姓氏決定、不計分'),
      h('div', { class: 'name-score' }, h('div', { class: 'name-chars' }, chars), ring),
      gridCards, gridDetails),
    h('section', { class: 'card' },
      cardHead(h, 'compass', `三才「${r.sancai.elements}」・${r.sancai.gradeText}`, '天格、人格、地格的五行生剋'),
      h('p', { text: r.sancai.summary }),
      h('ul', { class: 'reasons' }, r.sancai.lines.map((t) => h('li', { class: 'tone-info', text: t }))),
      h('p', { class: 'hint', text: '三才依五行生剋推算，和部分書上的固定表會有出入（例如有的派別把「木剋土」當成「樹種在土裡」的好搭配）。' })),
    h('section', { class: 'card' },
      cardHead(h, 'star', '唸法與音律', r.phonetics.ok ? `平仄：${r.phonetics.pattern}` : ''),
      h('ul', { class: 'reasons' }, (r.phonetics.ok ? r.phonetics.notes : [r.phonetics.text]).map((t) => h('li', { class: 'tone-info', text: t }))),
      r.bazi ? h('h3', { text: '和八字五行的搭配' }) : null,
      r.bazi ? h('ul', { class: 'reasons' }, r.bazi.lines.map((t) => h('li', { class: 'tone-info', text: t }))) : null,
      r.bazi ? h('p', { class: 'hint', text: '喜用五行依日主強弱判斷（扶抑法），怎麼算的在「開運佈置」有完整說明。' }) : null,
      h('details', { class: 'more' }, h('summary', { text: '計算規則' }), h('ul', { class: 'plain small' },
        h('li', { text: '台灣最常見的熊崎式：筆畫用康熙字典筆畫（部首還原本字：氵4、扌4、忄4、艹6、阝左 8 右 7、王字旁 5）。' }),
        h('li', { text: '國字數字一～十以數值計（「四」算 4 畫）。罕用字查不到時可以手動輸入筆畫。' }),
        h('li', { text: '天格＝單姓＋1（複姓兩字相加）；人格＝姓末字＋名首字；地格＝單名＋1（複名相加）；總格＝全部相加；外格＝天格＋地格－人格。' }),
        h('li', { text: '超過 81 減 80；五行看個位數：1、2 木，3、4 火，5、6 土，7、8 金，9、0 水。' }),
        h('li', { text: '筆畫資料由 Unicode Unihan 換算；約 1% 的字各家筆畫不同（多為異體字）。' })))),
  ];
}
