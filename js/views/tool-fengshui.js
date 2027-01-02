// 命盤 → 開運佈置：重點（一句放哪裡、下面最多五件事各一行）、財庫在哪裡（命裡與家裡）、方位（個人吉方與今年九宮飛星）、
// 格局改不了怎麼化解（勾選自家狀況）、擺什麼（水晶、植物、花、魚）、辦公座位。依據都是民俗風水，畫面上講明是參考。
// 每張卡外面只留結論，為什麼、怎麼挑、怎麼照顧收在卡片自己的摺疊裡（2026-12-23 使用者同意收短：以前 8.4 屏，第一屏只看得到第一條重點）。

import { h, s as svg, fill, segmented } from '../ui/dom.js';
import { load, save, remove } from '../ui/storage.js';
import { cardHead } from '../ui/icons.js';
import { basisDetails, gapLine } from '../ui/master.js';
import { asProcess } from '../ui/fold.js';
import { order, playWhenVisible, scrollToEl } from '../ui/motion.js';
import { AREAS, ISSUES, PRINCIPLE, tailor, pickIssues, STAR_CURE_WHY } from '../core/fengshui-fix.js';
import { loadProfile } from './profile.js';
import { luopan, flightPath, FLY_ORDER } from '../ui/charts.js';
import { openCompass, compassDenied } from '../ui/compass-live.js';
import { askOrientation } from '../ui/orientation.js';
import { lifeAt } from '../core/age.js';
import { DIR_DEG, MOUNTAINS } from '../core/compass.js';
import { basisText } from '../core/sources.js';
import { fengshuiBasis } from '../core/master-basis.js';

const STEP = [['move', '能改就改'], ['block', '改不了：擋'], ['cure', '擋不了：化']];

/** 一行一件事：前面是小標籤（擺什麼、別動工…），後面一句話 */
const tagRows = (rows, attrs = {}) => h('ul', { class: 'fix-steps', ...attrs }, rows.map((x) => h('li', {}, h('span', { class: `fix-tag ${x.cls || 'block'}`, text: x.tag }), h('span', { text: x.text }))));

/** 一項狀況的化解：為什麼、三段做法、依喜用挑植物 */
function remedyEl(issue, ys) {
  const extra = tailor(issue, ys);
  return h(
    'details',
    { class: 'fix', open: true },
    h('summary', { text: issue.label }),
    h('p', { class: 'muted small', text: issue.why }),
    h('ol', { class: 'fix-steps' }, STEP.filter(([k]) => issue[k]).map(([k, tag]) => h('li', {}, h('span', { class: `fix-tag ${k}`, text: tag }), h('span', { text: issue[k] })))),
    extra ? h('p', { class: 'hint', text: extra }) : null,
  );
}

/** 俯視的房間示意圖：大門在下方牆上，財位在最裡面的角落（斜對角） */
function roomDiagram(door, corners) {
  const doorX = { left: 40, middle: 110, right: 180 }[door];
  const spot = (x) => [svg('circle', { cx: x, cy: 34, r: 18, class: 'room-spot' }), svg('text', { x, y: 39, 'text-anchor': 'middle', class: 'room-label' }, '財位')];
  return svg(
    'svg',
    { viewBox: '0 0 220 160', class: 'room', role: 'img', 'aria-label': `房間示意圖：大門在${{ left: '左邊', middle: '中間', right: '右邊' }[door]}，財位在${corners.map((c) => (c === 'left' ? '左後方' : '右後方')).join('與')}的角落` },
    svg('rect', { x: 10, y: 10, width: 200, height: 130, rx: 6, class: 'room-wall' }),
    ...corners.flatMap((c) => spot(c === 'left' ? 34 : 186)),
    svg('line', { x1: doorX - 22, y1: 140, x2: doorX + 22, y2: 140, class: 'room-door' }),
    svg('path', { d: `M${doorX - 22} 140 A44 44 0 0 1 ${doorX + 22} 140`, class: 'room-arc' }),
    svg('text', { x: doorX, y: 156, 'text-anchor': 'middle', class: 'room-label muted' }, '大門'),
  );
}

// 九宮格依地圖方向排（上北下南），和羅盤圖「上南下北」不同，所以格子裡都寫上方位
const GRID = [['西北', '北', '東北'], ['西', '中', '東'], ['西南', '南', '東南']];

// ── 宅盤（玄空飛星）：坐向（二十四山）和入住年只存在這支手機（fsHouse），沒填就只看「方位」卡的年月飛星
const DIR8 = ['北', '東北', '東', '東南', '南', '西南', '西', '西北'];
// 坐向選單依「坐」的方位分組，每個方位三山（例：坐北是壬、子、癸）
const SIT_GROUPS = DIR8.map((dir, k) => ({ dir, face: DIR8[(k + 4) % 8], sits: [23, 0, 1].map((o) => MOUNTAINS[(3 * k + o) % 24]) }));
const faceOf = (sit) => MOUNTAINS[(MOUNTAINS.indexOf(sit) + 12) % 24];
// 入住年從四運開始那年（1924）列起：更早的房子多半大修過，說明裡請大家改填大修那一年
const HOUSE_FROM = 1924;

/** 讀這支手機存的坐向、入住年；格式不對的欄位當成沒填（舊資料壞掉也不會讓整張卡出錯） */
function readHouse(maxYear) {
  const v = load('fsHouse', null) || {};
  return {
    sit: typeof v.sit === 'string' && v.sit.length === 1 && MOUNTAINS.includes(v.sit) ? v.sit : '',
    year: Number.isInteger(v.year) && v.year >= HOUSE_FROM && v.year <= maxYear ? v.year : 0,
    deg: Number.isFinite(v.deg) ? v.deg : null,
  };
}

/** 宅盤卡：選坐向和入住年（或用手機羅盤量坐向），排出運盤、山星、向星，疊上今年和這個月的飛星 */
function houseCard({ X, F, r, sheet, today }) {
  let house = readHouse(today.y);
  const now = X.periodOfYear(r.year);
  const avoid = X.avoidStars(now);
  const result = h('div', { 'aria-live': 'polite' });
  const keep = () => (house.sit || house.year ? save('fsHouse', house) : remove('fsHouse'));
  const sitSel = h('select', {
    'aria-label': '坐向',
    // 手動改坐向：之前用羅盤量到的度數就不算數了
    onchange: (e) => { house = { ...house, sit: e.target.value, deg: null }; keep(); paint(); },
  }, h('option', { value: '', text: '還沒選' }), SIT_GROUPS.map((g) => h('optgroup', { label: `坐${g.dir}（向${g.face}）` }, g.sits.map((m) => h('option', { value: m, text: `${m}山${faceOf(m)}向` })))));
  const years = [];
  for (let y = today.y; y >= HOUSE_FROM; y -= 1) years.push(h('option', { value: String(y), text: `${y} 年（${X.STAR_NAME[X.periodOfYear(y)].slice(0, 1)}運）` }));
  const yearSel = h('select', {
    'aria-label': '入住年',
    onchange: (e) => { house = { ...house, year: Number(e.target.value) }; keep(); paint(); },
  }, h('option', { value: '', text: '還沒選' }), years);
  const clearBtn = h('button', { type: 'button', class: 'btn', text: '清除', 'aria-label': '清除坐向和入住年', onclick: () => { house = { sit: '', year: 0, deg: null }; keep(); paint(); } });
  const MEASURE = '用手機羅盤量坐向';
  const measureBtn = h('button', {
    type: 'button',
    class: 'btn primary',
    text: MEASURE,
    // iPhone 的方向權限要在點擊當下要（和「用手機羅盤找方位」一樣），拿到結果才開面板
    onclick: () => askOrientation().then((st) => (st === 'granted'
      ? openCompass({
        sheet,
        personal: null,
        targets: [],
        pick: {
          title: '量坐向',
          label: '用這個方向當向',
          hint: X.HOUSE_MEASURE,
          describe: (deg) => {
            const f = X.facingFromDegree(deg);
            return `量到：${f.sit}山${f.face}向${f.near ? `（靠近${f.near}，兼向）` : ''}`;
          },
          onPick: (deg) => {
            const f = X.facingFromDegree(deg);
            house = { ...house, sit: f.sit, deg: f.deg };
            keep();
            paint();
          },
        },
      })
      : compassDenied(sheet, MEASURE))),
  });
  const tone = (n) => (n === now ? 'now' : avoid.includes(n) ? 'bad' : '');
  const paint = () => {
    sitSel.value = house.sit;
    yearSel.value = house.year ? String(house.year) : '';
    clearBtn.hidden = !house.sit && !house.year;
    if (!house.sit || !house.year) {
      const missing = [house.sit ? null : '坐向', house.year ? null : '入住年'].filter(Boolean).join('和');
      fill(result, h('p', { class: 'muted small', text: `選好${missing}（坐向也可以用手機羅盤量），就會排出這間房子的宅盤。坐向和入住年只存在這支手機。` }));
      return;
    }
    const c = X.houseChart({ sit: house.sit, period: X.periodOfYear(house.year) });
    const advice = X.houseAdvice(c, { now, bad: r.bad, monthAt: r.month.at, year: r.year, before: r.before });
    const f = house.deg == null ? null : X.facingFromDegree(house.deg);
    const note = f && f.sit === house.sit ? X.facingNote(f) : null;
    const mark = (dir) => (dir === c.sitDir ? '・坐' : dir === c.faceDir ? '・向' : '');
    const cells = GRID.flat().map((dir) => h('div', { class: `xk-cell${mark(dir) ? ' axis' : ''}` },
      h('small', { text: `${F.place(dir)}${mark(dir)}` }),
      h('span', { class: 'xk-stars' },
        h('span', { class: tone(c.mountain[dir]) }, h('small', { text: '山' }), String(c.mountain[dir])),
        h('span', { class: tone(c.water[dir]) }, h('small', { text: '向' }), String(c.water[dir]))),
      h('span', { class: 'xk-base', text: `運${c.base[dir]}` }),
      h('span', { class: 'xk-ym', text: `年${r.flying.at[dir]}・月${r.month.at[dir]}` })));
    fill(result,
      note ? h('p', { class: note.warn ? 'warn' : 'muted small', text: note.text }) : null,
      h('p', { class: 'gold', text: `${c.label}・${X.STAR_NAME[c.period].slice(0, 1)}運的房子（${house.year} 年入住）` }),
      h('div', { class: 'xk-grid', role: 'group', 'aria-label': `${c.label}的宅盤，上北下南` }, cells),
      h('p', { class: 'muted small', text: `每一格：左邊是山星（看人）、右邊是向星（看財），下面是運星，最下面是 ${r.year} 年和這個月的飛星。綠字是現在當運的${X.STAR_NAME[now]}，紅字是要小心的${avoid.map((n) => X.STAR_NAME[n]).join('、')}。上北下南。` }),
      h('ul', { class: 'reasons' }, advice.map((x) => h('li', { class: `tone-${x.tone}` }, h('b', { text: `${x.title}：` }), h('span', { text: x.text })))));
  };
  paint();
  return h(
    'section',
    { class: 'card', id: 'fs-house' },
    cardHead(h, 'home', '宅盤（玄空飛星）', '這間房子自己的飛星'),
    h('p', { class: 'muted small', text: '「方位」卡的九宮飛星每間房子都一樣；宅盤是這間房子自己的：用坐向和入住那年的「運」排出山星（看人）和向星（看財），再疊上今年和這個月的飛星。' }),
    h('div', { class: 'field' }, h('span', { class: 'field-label', text: '坐向' }), sitSel),
    h('div', { class: 'field' }, h('span', { class: 'field-label', text: '入住年' }), yearSel),
    h('p', { class: 'muted small', text: '一月、二月初（立春前）搬進去的算前一年；後來大修過（換大門、屋頂、整間重新裝修）的，填大修那一年。' }),
    h('div', { class: 'actions' }, measureBtn, clearBtn),
    result,
    h('details', { class: 'more' }, h('summary', { text: '怎麼量坐向、怎麼看宅盤' }), h('ul', { class: 'reasons' }, X.HOUSE_HELP.map((t) => h('li', { class: 'tone-info', text: t })))),
  );
}

export async function drawFengshui(p, input, opts, { ctx, actions, mayaTime }) {
  const [prof, F, X, T] = await Promise.all([loadProfile(ctx, p, input, opts, { mayaTime, withName: false }), import('../core/fengshui.js'), import('../core/xuankong.js'), import('../core/tiaohou.js')]);
  let door = load('fsDoor', 'middle');
  if (!['left', 'middle', 'right'].includes(door)) door = 'middle';
  // 學齡前的孩子：第一張卡、擺什麼、座位都換成孩子的房間。大人看自己的：名單上有未滿 6 歲的孩子（朋友、同事的不算）就多一行收好小東西
  const life = lifeAt(input.date.y, opts.today.y);
  const tot = life === 'tot';
  const tiny = ctx.getPeople().some((x) => {
    const i = ['friend', 'colleague'].includes(x.relation) ? null : ctx.inputOf(x);
    return !!i && lifeAt(i.date.y, opts.today.y) === 'tot';
  });
  const build = () => F.buildFengshui({ bazi: prof.bazi, ziwei: prof.ziwei, birth: input.date, gender: p.gender || null, today: opts.today, door, life, tiny });
  let r = build();

  const planBox = h('ol', { class: 'plan' });
  const planSum = h('summary');
  const cornerBox = h('div', { 'aria-live': 'polite' });
  const paint = () => {
    fill(planBox, ...order(r.plan.map((t) => h('li', { text: t }))));
    planSum.textContent = `看全部 ${r.plan.length} 條重點和原因`;
    fill(cornerBox, roomDiagram(door, r.corner.corners), h('p', { class: 'gold', text: r.corner.text }));
  };
  paint();
  const doorSeg = segmented({
    name: 'fs-door',
    label: '大門在牆的哪一邊',
    value: door,
    options: [{ value: 'left', label: '左邊' }, { value: 'middle', label: '中間' }, { value: 'right', label: '右邊' }],
    onChange: (v) => { door = v; save('fsDoor', v); r = build(); paint(); },
  });

  // 格局化解：勾選的狀況記在這支手機（下次打開還在）
  let issueIds = load('fsIssues', []);
  if (!Array.isArray(issueIds)) issueIds = [];
  let area = load('fsArea', 'door');
  if (!AREAS.some((a) => a.id === area)) area = 'door';
  const checkBox = h('div', { class: 'fix-checks' });
  const chosenBox = h('div', { 'aria-live': 'polite' });
  const areaSel = h('select', { 'aria-label': '哪個地方有狀況', onchange: (e) => { area = e.target.value; save('fsArea', area); paintFix(); } }, AREAS.map((a) => h('option', { value: a.id, text: a.label })));
  areaSel.value = area;
  const paintFix = () => {
    fill(checkBox, ...ISSUES.filter((x) => x.area === area).map((x) => h('label', { class: 'check' },
      h('input', {
        type: 'checkbox',
        checked: issueIds.includes(x.id),
        onchange: (e) => {
          issueIds = e.target.checked ? [...issueIds, x.id] : issueIds.filter((id) => id !== x.id);
          save('fsIssues', issueIds);
          paintFix();
        },
      }),
      h('span', { text: x.label }))));
    const chosen = pickIssues(issueIds);
    fill(chosenBox, chosen.length
      ? h('div', {}, h('h3', { text: `勾選的 ${chosen.length} 個狀況怎麼化解` }), ...chosen.map((x) => remedyEl(x, r.ys)))
      : null);
  };
  paintFix();
  // 勾選的清單收著（五、六個勾選框就半屏）；以前勾過的人打開就看得到勾了什麼
  const fixPick = h('details', { class: 'more', id: 'fs-fix-pick', open: pickIssues(issueIds).length > 0 }, h('summary', { text: '勾選家裡或座位的狀況' }),
    h('div', { class: 'field' }, h('span', { class: 'field-label', text: '哪個地方有狀況' }), areaSel),
    checkBox);
  const fixCard = h(
    'section',
    { class: 'card', id: 'fs-fix' },
    cardHead(h, 'shield', '格局改不了？這樣化解', '租屋、固定座位也做得到'),
    h('p', { text: '樑壓床、門對門、財位是窗戶…都有解：勾選家裡的狀況，就會列出怎麼化解。' }),
    fixPick,
    chosenBox,
    h('details', { class: 'more' }, h('summary', { text: '化解的順序' }), h('p', { class: 'small', text: PRINCIPLE })),
  );
  const gotoFix = (id) => {
    area = id;
    save('fsArea', area);
    areaSel.value = area;
    fixPick.open = true;
    paintFix();
    scrollToEl(fixCard);
  };

  const ys = r.ys;
  // 調候只附一句對照：佈置預設照扶抑法，免得老師講的用神和這裡不同時讓人以為算錯。
  // 在八字頁改選了別種取法的人，理由那句已經寫是照哪一種（bazi.js 的 yongShen），不再拿扶抑法來對
  const th = ys && ys.method === 'fuyi' ? T.tiaohou(prof.bazi, ys) : null;
  const store = r.store;
  const items = r.items;
  const fs = r.flying;
  const cells = GRID.flat().map((dir) => {
    const s = fs.stars.find((x) => x.dir === dir);
    const ms = r.month.stars.find((x) => x.dir === dir);
    // 格子依「飛到的順序」落下（--i），和金色的飛星路線同步
    return h('div', { class: `ls-cell ${s.kind}`, style: { '--i': String(FLY_ORDER.indexOf(dir)) } }, h('small', { text: F.place(dir) }), h('b', { text: s.name.slice(0, 2) }), h('span', { class: 'small', text: s.theme.split('，')[0].split('（')[0] }), h('span', { class: `ls-month ${ms.kind}`, text: `本月${ms.name.slice(0, 2)}` }));
  });

  // 手機羅盤要找的方位：第一個是預設（今年的當運財星）；落在房子中央的星沒有方向可指，不列。
  // 隔年 1 月到立春前（r.before）年飛星還是上一年的：不叫「今年財星」，選單和圖例寫「立春前財星」，
  // 提示句是「東南的○○」，接「立春前」讀不順，只寫「財星」
  const starAt = (n) => fs.stars.find((x) => x.star === n);
  const yr = r.before ? '立春前' : '今年';
  // 財星落在太歲、歲破時佈置重點叫人那裡不擺東西：不當財位指過去（太歲、歲破的目標已經指著那裡）。
  // 喜用的方位照佈置重點挑的放（碰上五黃、二黑、太歲、歲破就換成同喜用沒碰上的、或次要喜用的方位）；
  // 退到財星或書桌時沒有另外的方位可指。以前一律指喜用的第一個方位，2026 年喜用水的孩子會被指到歲破
  const wealthTarget = (n, id) => (r.bad[starAt(n).dir]
    ? null
    : { id, label: `${yr}財星（${n === 9 ? '九紫' : '八白'}）`, name: `${r.before ? '' : '今年'}財星（${n === 9 ? '九紫' : '八白'}）`, legend: `${yr}財星`, mark: '財', dir: starAt(n).dir, kind: 'good' });
  const firstDir = (list) => list.split('、').find((d) => d in DIR_DEG);
  const ysTarget = !items ? null
    : !r.spot.clash.length || r.spot.by === 'primary'
      ? { id: 'ys', label: `喜用「${ys.primary}」的方位`, name: `喜用${ys.primary}方位`, legend: `喜用${ys.primary}的方位`, mark: ys.primary, dir: firstDir(r.spot.by === 'primary' ? r.spot.to : items.primary.direction), kind: 'good' }
      : r.spot.by === 'secondary'
        ? { id: 'ys', label: `次要喜用「${ys.secondary}」的方位`, name: `次要喜用${ys.secondary}方位`, legend: `次要喜用${ys.secondary}的方位`, mark: ys.secondary, dir: firstDir(r.spot.to), kind: 'good' }
        : null;
  // 羅盤面板開在分頁外面的面板（#sheet），畫面層換名字（ui/you-watch.js）管不到：看別人時自己寫名字，
  // 以前看小寶也寫「你的生氣方」（V2 F3；稱呼規則見 .claude/rules/who-voice.md）
  const who = !p.self && p.name ? p.name : '你';
  const compassTargets = [
    wealthTarget(9, 'nine'),
    wealthTarget(8, 'eight'),
    r.personal ? { id: 'sheng', label: `${who}的生氣方（個人財位）`, name: '生氣方', legend: `${who}的生氣方`, mark: '生', dir: r.personal.stars.find((x) => x.key === '生氣').dir, kind: 'good' } : null,
    ysTarget,
    { id: 'five', label: '要避開：五黃', name: '五黃煞（要避開）', legend: '五黃煞（避開）', mark: '煞', dir: starAt(5).dir, kind: 'bad' },
    { id: 'taisui', label: '要避開：太歲', name: '太歲（要避開）', legend: '太歲（避開）', mark: '太', dir: fs.taisui.dir, kind: 'bad' },
    // 歲破和太歲一樣不擺東西（第五十六輪）：羅盤也指出來
    { id: 'breaker', label: '要避開：歲破', name: '歲破（要避開）', legend: '歲破（避開）', mark: '破', dir: fs.taisui.breaker, kind: 'bad' },
  ].filter((t) => t && t.dir in DIR_DEG);
  const compassBtn = h('button', {
    type: 'button',
    class: 'btn primary',
    text: '用手機羅盤找方位',
    // iPhone 的方向權限要在點擊當下要，所以先呼叫 askOrientation，拿到結果才開面板
    onclick: () => askOrientation().then((st) => (st === 'granted' ? openCompass({ sheet: ctx.sheet, personal: r.personal, targets: compassTargets }) : compassDenied(ctx.sheet))),
  });

  const basis = basisText(fengshuiBasis({ kua: !!r.personal, ys: !!ys, noHour: !input.time }), opts);
  const cards = [
    h(
      'section',
      { class: 'card feature' },
      cardHead(h, 'gem', '開運佈置重點', `${ys ? `五行補「${ys.primary}」・` : ''}${r.year} 年${r.before ? `（到 ${r.before.m}/${r.before.d - 1}）` : ''}`),
      h('p', { class: 'story-lead', id: 'fs-lead', text: r.head.lead }),
      tagRows(r.head.rows, { id: 'fs-head' }),
      // 手機羅盤是動手找方位的工具，不是推算過程：留在外面（羅盤圖、八宅吉凶、飛星收進「看推算過程」後，以前要先打開才找得到）
      h('div', { class: 'actions' }, compassBtn),
      h('p', { class: 'muted small', text: `站在家裡中心點打開，會指出${r.before ? '現在（立春前）的財星' : '今年財星'}、你的生氣方和要避開的方位。` }),
      h('details', { class: 'more', id: 'fs-plan' }, planSum, planBox),
      // 怎麼算出「對你有幫助的五行」是推算過程（日主強弱、扶抑、調候），收在小摺疊裡；結論的擺設照樣攤開
      ys ? h('details', { class: 'more' }, h('summary', { text: `「${ys.primary}」怎麼算出來的` }), h('p', { class: 'small', text: `${ys.reasons.join('')}${th ? ` ${th.brief}` : ''}` })) : h('p', { class: 'warn', text: '生日資料不完整，擺設建議只能給一般原則。' }),
      // 這一頁沒有老師卡，第一張就是結論：依據跟在它後面
      gapLine(basis),
      basisDetails(basis),
    ),
    h(
      'section',
      { class: 'card' },
      cardHead(h, 'coin', '財庫在哪裡', '家裡的財位，和命裡的財庫'),
      h('p', { class: 'field-label', text: '站在大門往屋裡看，大門在牆的哪一邊？' }),
      doorSeg,
      cornerBox,
      h('details', { class: 'more', id: 'fs-corner' }, h('summary', { text: '財位要擺什麼、不要放什麼' }),
        h('b', { class: 'small', text: '財位要' }),
        h('ul', { class: 'reasons' }, r.rules.do.map((t) => h('li', { class: 'tone-good', text: t }))),
        h('b', { class: 'small', text: '財位不要' }),
        h('ul', { class: 'reasons' }, r.rules.avoid.map((t) => h('li', { class: 'tone-bad', text: t }))),
        h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn', text: '財位是窗戶、走道或廁所？看化解', onclick: () => gotoFix('wealth') }))),
      // 命裡的財庫是八字、紫微的推算（庫、宮位、四化）
      h('details', { class: 'more', id: 'fs-store' }, h('summary', { text: '命裡的財庫（八字、紫微怎麼看）' }),
        store.bazi ? h('ul', { class: 'reasons' }, store.bazi.lines.map((t) => h('li', { class: 'tone-info' }, h('span', { class: 'sys sys-八字', text: '八字' }), h('span', { text: t })))) : null,
        store.ziwei ? h('ul', { class: 'reasons' }, store.ziwei.lines.map((t) => h('li', { class: store.ziwei.tone > 0 ? 'tone-good' : store.ziwei.tone < 0 ? 'tone-bad' : 'tone-info' }, h('span', { class: 'sys sys-紫微', text: '紫微' }), h('span', { text: t })))) : h('p', { class: 'muted small', text: '紫微的田宅宮（財庫）需要出生時間與性別。' })),
    ),
    // 羅盤八宅和今年九宮飛星分成兩張（12/8 介面盤點：合在一起 4.2 屏，「跳到」只看得到「方位」，找不到今年的財位）
    // 羅盤（八宅吉凶方）、今年九宮飛星、宅盤是推算過程：收進命盤頁的「看推算過程」，結論已經寫在上面的佈置重點
    asProcess(h(
      'section',
      { class: 'card', id: 'fs-direction' },
      cardHead(h, 'compass', '方位', r.personal ? `你是${r.personal.name}（${r.personal.group}）・羅盤與吉凶方` : '羅盤與手機指南針'),
      playWhenVisible(luopan(r.personal)),
      r.personal ? h('div', { class: 'lp-legend', 'aria-hidden': 'true' }, h('span', { class: 'good', text: '你的吉方' }), h('span', { class: 'bad', text: '你的凶方' })) : null,
      h('p', { class: 'muted small center', text: '羅盤北在上：外圈是二十四山，中圈是八個方位（有填性別會標出你的八宅吉凶），內圈是後天八卦。手機指南針在上面「開運佈置重點」那張。' }),
      r.personal ? h('h3', { text: '你的吉方與凶方（八宅）' }) : null,
      r.personal ? h('p', { class: 'muted small', text: '每個方位有一顆「遊年星」。吉方放同五行的東西加強；床、座位剛好在凶方又搬不動時，用「洩」的五行化解（比硬剋溫和，是八宅派常見作法）。' }) : null,
      r.personal
        ? h('ul', { class: 'reasons' }, r.personal.stars.map((s) => h('li', { class: s.good ? 'tone-good' : 'tone-bad' }, h('b', { text: `${s.dir}・${s.key}（${s.star}${s.wx}）：` }), h('span', { text: `${s.use}。${(r.kuaNow[s.key] || {}).tip || s.tip}。${s.good ? ((r.kuaNow[s.key] || {}).boost ? `${r.kuaNow[s.key].boost}。` : `加強：${s.boost}。`) : `改不了的話，化解：${s.cure}。`}` }))))
        : h('p', { class: 'muted', text: '個人吉方（八宅命卦）要看性別，到「我的」補上就會出現。' }),
    )),
    asProcess(h(
      'section',
      { class: 'card', id: 'fs-flying' },
      cardHead(h, 'grid', `${r.year} 年的財位與煞位`, r.before ? `九宮飛星：用到 ${r.before.m}/${r.before.d - 1}，立春（${r.before.m}/${r.before.d}）起換 ${r.next.year} 年` : '九宮飛星：今年財星、五黃、太歲各在哪個方向'),
      playWhenVisible(h('div', { class: 'luoshu-wrap' }, h('div', { class: 'luoshu', role: 'group', 'aria-label': `${r.year} 年九宮飛星，上北下南` }, cells), flightPath())),
      h('p', { class: 'muted small center', text: `上北下南（和地圖一樣）。大字是 ${r.year} 年的星，小字是這個月（${r.month.from.m}/${r.month.from.d}–${r.month.to.m}/${r.month.to.d}）的星。金線是飛星的順序：從中宮出發，依洛書飛到西北、西、東北、南、北、西南、東、東南。` }),
      h('p', { class: 'muted small', text: fs.period.note }),
      h('ul', { class: 'reasons' }, r.goodStars.map((s) => h('li', { class: 'tone-good', text: `${F.place(s.dir)}・${s.name}：${s.theme}。${s.tip}。` })), r.badStars.map((s) => h('li', { class: 'tone-bad', text: `${F.place(s.dir)}・${s.name}：${s.theme}。${s.tip}。${STAR_CURE_WHY[s.star] || ''}` }))),
      // 太歲「可坐不可向」：《欽定協紀辨方書》卷三太歲條引《神樞經》「不可向之」，按語「向之云者，與太歲對，則身居歲破之地也」，
      // 歲破條「向歲破即坐太歲」。背靠太歲可以，不能面向太歲；以前寫成「不要背對太歲」，剛好講反
      h('p', { class: 'warn', text: r.before
        ? `太歲在${fs.taisui.dir}（${fs.taisui.zhi}）、歲破在${fs.taisui.breaker}：這兩個方位立春前避免動土、裝修，座位不要面向太歲。立春（${r.before.m}/${r.before.d}）起太歲換到${r.next.flying.taisui.dir}、歲破換到${r.next.flying.taisui.breaker}。`
        : `太歲在${fs.taisui.dir}（${fs.taisui.zhi}）、歲破在${fs.taisui.breaker}：這兩個方位今年避免動土、裝修，座位不要面向太歲。` }),
    )),
    asProcess(houseCard({ X, F, r, sheet: ctx.sheet, today: opts.today })),
    fixCard,
  ];

  if (items && tot) {
    cards.push(h('section', { class: 'card', id: 'fs-items' },
      cardHead(h, 'sparkle', '孩子的房間用什麼', `主要補「${ys.primary}」，其次「${ys.secondary}」`),
      tagRows([
        { tag: '主要', text: `${r.room}。` },
        { tag: '次要', text: `${F.totRoom(ys.secondary)}。` },
        { tag: '先不擺', text: '水晶、植物、花、魚缸等孩子大一點再擺；家裡已經有的，移到孩子拿不到的地方。' },
      ])));
  } else if (items) {
    const crystals = [...items.primary.crystals, ...items.secondary.crystals.slice(0, 1)];
    // 以前最上面還有一格「有利方位」寫五行本來的方位（南），和重點卡今年改放的方位（東、東南）打架：放哪裡只在重點卡講
    cards.push(h(
      'section',
      { class: 'card', id: 'fs-items' },
      cardHead(h, 'sparkle', '擺什麼最好', `主要補「${ys.primary}」，其次「${ys.secondary}」`),
      tagRows([
        { tag: '顏色', text: `${items.primary.colors}；次要${items.secondary.colors}` },
        { tag: '形狀', text: items.primary.shapes },
        { tag: '材質', text: items.primary.materials },
        { tag: '水晶', text: crystals.map((c) => c.name).join('、') },
        { tag: '植物', text: items.primary.plants.join('、') },
        { tag: '花', text: items.primary.flowers.join('、') },
        { tag: '養魚', text: r.fish.title },
      ]),
      h('details', { class: 'more', id: 'fs-items-more' }, h('summary', { text: '每一樣的用處、養魚怎麼養' }),
        r.placeNote ? h('p', { class: 'warn', text: r.placeNote }) : null,
        h('h3', { text: '水晶' }),
        h('ul', { class: 'reasons' }, crystals.map((c) => h('li', { class: 'tone-good', text: `${c.name}：${c.use}` }))),
        h('h3', { text: '植物' }),
        h('p', { text: items.primary.plantNote }),
        h('h3', { text: `養魚：${r.fish.title}` }),
        h('p', { text: r.fish.text }),
        h('ul', { class: 'reasons' }, h('li', { class: 'tone-info', text: r.fish.where }), h('li', { class: 'tone-info', text: r.fish.care }))),
    ));
  }

  cards.push(h(
    'section',
    { class: 'card', id: 'fs-seat' },
    tot ? cardHead(h, 'home', '孩子的床和房間', '床怎麼擺、哪些東西要收好') : cardHead(h, 'pen', '辦公室與座位', '面向、靠山、桌上擺什麼'),
    h('p', { text: r.deskLead }),
    h('details', { class: 'more', id: 'fs-seat-more' }, h('summary', { text: `${r.desk.length} 條原則，改不了怎麼辦` }),
      h('ul', { class: 'reasons' }, r.desk.map((t) => h('li', { class: 'tone-info' }, h('span', { text: t.rule }), t.fix ? h('span', { class: 'fix-alt' }, h('b', { text: '改不了：' }), t.fix) : null))),
      h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn', text: `${tot ? '臥室' : '座位'}的其他狀況怎麼化解`, onclick: () => gotoFix(tot ? 'bedroom' : 'office') }))),
    h('p', { class: 'hint', text: '風水是民俗說法，不是保證；真正改善處境的是行動。擺設當作提醒自己的儀式感就好，不需要花大錢買開運物。' }),
    actions(p, 'fengshui', '開運佈置', [r.head.lead, ...r.head.rows.map((x) => `${x.tag}：${x.text}`)].join(' ')),
  ));
  return cards;
}
