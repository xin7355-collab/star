// 「配對」：快速（只選星座）／精準（從名單選人或另外輸入生日，看兩張星盤的實際度數相位）；
// 最多 5 人，多人取兩兩平均。每次配對結果自動存進「我的」查詢紀錄（只在手機）。
// 兩個人時，名字和分數下面就是「老師怎麼看」：依兩人的關係（還在認識／交往中／已婚）給斷語、化解、下一步、紅燈與專線；
// 精準模式兩人都有生日時，併入八字合婚（日主生剋、喜用互補、生肖與日柱合沖、通關）和兩個人都順的日子。
// 分數怎麼來的、兩張星盤的連線圖和逐條相位收進「看推算過程」（ui/fold.js），要看再打開。
// 家人、朋友、同事（couple.js 的 notCouple）：分數一樣，句子、四項名稱、血型、圖上的線和圖卡都不照情侶講。

import { h, s, clear, segmented, scoreClass, fill, nextId } from '../ui/dom.js';
import { createBirthForm } from '../ui/birthform.js';
import { buildNatal, signOptions } from '../core/natal.js';
import { scorePair, scoreGroup, groupVerdict, MAX_PEOPLE, SYN_BODIES, SYN_NAME } from '../core/synastry.js';
import { SIGNS, mainSunSign } from '../core/zodiac.js';
import { bloodMatch } from '../core/blood.js';
import { load, save } from '../ui/storage.js';
import { masterCard } from '../ui/master.js';
import { processFold } from '../ui/fold.js';
import { cardHead } from '../ui/icons.js';
import { coupleReading, sharedDays, STATUSES, RED_FLAGS, notCouple, notCoupleNote, notLoversHint, isMinor, minorNote, defaultPartner } from '../core/couple.js';
import { basisText } from '../core/sources.js';
import { matchBasis } from '../core/master-basis.js';
import { spanLine } from '../core/span.js';
import { zoneToday, DEFAULT_TZ } from '../core/tz.js';
import { ringTo, scrollToEl, reveal, playWhenVisible } from '../ui/motion.js';
import { revealResult, announce } from '../ui/reveal.js';
import { FATE, fateLayout, signLabel, sparklePath, constellation } from '../core/fate-thread.js';
import { legible } from '../ui/svg-fit.js';
import { inPlace } from '../ui/in-place.js';
import { failureText } from '../ui/stale-module.js';

const ROWS = [
  ['Sun', '太陽'],
  ['Moon', '月亮'],
  ['Venus', '金星'],
  ['Mars', '火星'],
];

export function mountMatch(root, ctx) {
  let mode = load('matchMode', 'quick') === 'precise' ? 'precise' : 'quick';
  let quickPeople = [];
  let slots = []; // 精準模式：{ personId|'manual', form? }
  const resultBox = h('div', { class: 'match-result' });
  let status = load('matchStatus', 'couple');
  if (!STATUSES.some((x) => x.value === status)) status = 'couple';
  let masterToken = 0;

  let kid = null; // 頁首選的人未滿 18 歲時是他，不是就 null

  const thisYear = () => zoneToday(DEFAULT_TZ).y;

  /** 說明裡怎麼寫這個孩子：名字還是預設的「我」時寫「你」（未滿 6 歲寫「孩子」），不寫「我未滿 18 歲」 */
  const kidOf = (k) => (k.self && /^(我|未命名)$/.test(k.name) ? { ...k, name: ctx.callOf(ctx.getPeople().find((p) => p.self)) } : k);

  function initPeople() {
    const active = ctx.getActive();
    const adults = ctx.getPeople().filter((p) => !isMinor({ input: ctx.inputOf(p) }, thisYear()));
    kid = active && !adults.includes(active) ? kidOf(active) : null;
    // 頁首選著孩子：配對講的是大人的感情，兩格改從自己開始（自己也未滿 18 歲就留空，不幫他挑對象）
    const first = kid ? adults.find((p) => p.self) || null : active;
    const mySign = mainSunSign(ctx.natalOf(first)) ?? 0;
    quickPeople = [
      { name: first ? first.name : 'A', sunSign: mySign },
      { name: 'B', sunSign: (mySign + 4) % 12 },
    ];
    slots = [
      { personId: first ? first.id : 'manual', form: null },
      // 第二格先放配偶、伴侶或沒填關係的人；以前放名單上第一個別人（常是爸媽），老師解盤就把家人當情侶講。
      // 孩子不當誰的預設對象
      { personId: (kid && !first ? null : defaultPartner(adults, first))?.id || 'manual', form: null },
    ];
  }

  function render() {
    clear(root);
    root.append(
      ...(kid ? [goCard('match-kid', `頁首選的是${kid.name}，未滿 18 歲：配對講的是大人的感情，下面先${slots[0].personId === 'manual' ? '空著' : '從你自己開始'}。想看${kid.name}和家人怎麼相處，到「家人關係」。`, minorNote([kid]))] : []),
      segmented({
        name: 'match-mode',
        label: '配對方式',
        value: mode,
        options: [{ value: 'quick', label: '快速（星座）' }, { value: 'precise', label: '精準（生日）' }],
        onChange: (next) => {
          mode = next;
          save('matchMode', mode);
          clear(resultBox);
          render();
        },
      }),
      mode === 'quick' ? renderQuick() : renderPrecise(),
      resultBox,
    );
  }

  function personHeader(i, list) {
    return h(
      'div',
      { class: 'person-head' },
      h('b', { text: `第 ${i + 1} 位` }),
      list.length > 2 ? h('button', { type: 'button', class: 'link danger', text: '移除', onclick: () => { list.splice(i, 1); render(); } }) : null,
    );
  }

  function renderQuick() {
    const cards = quickPeople.map((p, i) => {
      const nameInput = h('input', { type: 'text', maxlength: 20, value: p.name, 'aria-label': `第 ${i + 1} 位名字`, oninput: (e) => { p.name = e.target.value; } });
      const select = h('select', { 'aria-label': `第 ${i + 1} 位星座`, onchange: (e) => { p.sunSign = parseInt(e.target.value, 10); } }, SIGNS.map((s, idx) => h('option', { value: String(idx), text: `${s.glyph} ${s.name}（${s.range}）` })));
      select.value = String(p.sunSign);
      return h('div', { class: 'card person' }, personHeader(i, quickPeople), h('div', { class: 'row2 name-sign' }, nameInput, select));
    });
    return h(
      'div',
      {},
      h('div', { class: 'person-list' }, cards),
      h(
        'div',
        { class: 'actions' },
        quickPeople.length < MAX_PEOPLE ? h('button', { type: 'button', class: 'btn ghost', text: '＋ 加一個人', onclick: () => { quickPeople.push({ name: String.fromCharCode(65 + quickPeople.length), sunSign: 0 }); render(); } }) : null,
        h('button', { type: 'button', class: 'btn primary', text: '開始配對', onclick: () => run(quickPeople.map((p, i) => ({ name: p.name.trim() || `第 ${i + 1} 位`, sunSign: p.sunSign }))) }),
      ),
    );
  }

  function renderPrecise() {
    const people = ctx.getPeople();
    const cards = slots.map((slot, i) => {
      const sel = h(
        'select',
        {
          'aria-label': `第 ${i + 1} 位`,
          onchange: (e) => {
            slot.personId = e.target.value;
            slot.form = null;
            render();
          },
        },
        people.map((p) => h('option', { value: p.id, text: p.self ? `${p.name}（我）` : p.name })),
        h('option', { value: 'manual', text: '另外輸入生日…' }),
      );
      sel.value = people.some((p) => p.id === slot.personId) ? slot.personId : 'manual';
      slot.personId = sel.value;
      // 性別選填：八字合婚的配偶星、同住的命卦要用；不填也能算
      if (slot.personId === 'manual' && !slot.form) slot.form = createBirthForm({ withName: true, withGender: true, name: String.fromCharCode(65 + i) });
      return h('div', { class: 'card person' }, personHeader(i, slots), sel, slot.personId === 'manual' ? slot.form.el : null);
    });
    return h(
      'div',
      {},
      h('p', { class: 'hint', text: '從「我的」名單選人最快；有出生時間會更準（月亮位置）。' }),
      h('div', { class: 'person-list' }, cards),
      h(
        'div',
        { class: 'actions' },
        slots.length < MAX_PEOPLE ? h('button', { type: 'button', class: 'btn ghost', text: '＋ 加一個人', onclick: () => { slots.push({ personId: 'manual', form: null }); render(); } }) : null,
        h('button', {
          type: 'button',
          class: 'btn primary',
          text: '開始配對',
          onclick: async (e) => {
            const btn = e.currentTarget;
            if (btn.disabled) return;
            btn.disabled = true;
            btn.textContent = '計算中…';
            try {
              await runPrecise();
            } finally {
              btn.disabled = false;
              btn.textContent = '開始配對';
            }
          },
        }),
      ),
    );
  }

  // 算到一半出錯要說：以前上一次的結果先清掉了，按了「開始配對」畫面上什麼都沒有
  const oops = (box, err, what) => fill(box, h('section', { class: 'card' },
    h('p', { class: 'warn', text: `${what}算到一半出錯（${err && err.message ? err.message : '原因不明'}）。再按一次「開始配對」；還是不行請截圖回報。` })));

  async function runPrecise() {
    try {
      const people = await readSlots();
      if (people) run(people);
    } catch (err) {
      oops(resultBox, err, '配對結果');
    }
  }

  /** 精準模式選的、另外輸入的生日 → 星盤；有人資料不完整就提示、回 null */
  async function readSlots() {
    const result = [];
    for (let i = 0; i < slots.length; i += 1) {
      const slot = slots[i];
      if (slot.personId !== 'manual') {
        const p = ctx.getPeople().find((x) => x.id === slot.personId);
        const natal = p ? ctx.natalOf(p) : null;
        if (!natal) {
          ctx.toast(`第 ${i + 1} 位的生日資料不完整，請到「我的」編輯`);
          return null;
        }
        result.push({ name: p.name, natal, bloodType: p.bloodType || '', input: ctx.inputOf(p), gender: p.gender || '', self: p.self === true, relation: p.relation || '' });
        continue;
      }
      const r = await slot.form.read();
      if (!r.ok) {
        ctx.toast(`第 ${i + 1} 位：${r.error}`);
        return null;
      }
      const natal = buildNatal(r.value);
      if (!natal.ok) {
        if (natal.needFold) slot.form.askFold(natal.options, runPrecise);
        else ctx.toast(`第 ${i + 1} 位：${natal.error}`);
        return null;
      }
      // 沒存名單的生日不經過 ctx.inputOf：生肖從哪天換要自己帶，兩個人才是同一種算法
      result.push({ name: r.value.name || `第 ${i + 1} 位`, natal, input: { ...r.value, animalYear: ctx.getSettings().animalYear }, gender: r.value.gender || '' });
    }
    return result;
  }

  function signText(person, key) {
    const opts = person.natal ? signOptions(person.natal, key) : key === 'Sun' ? [person.sunSign] : null;
    if (!opts) return '—';
    return opts.map((s) => SIGNS[s].short).join(' 或 ');
  }

  function run(people) {
    clear(resultBox);
    try {
      paintResult(people);
    } catch (err) {
      oops(resultBox, err, '配對結果');
    }
    scrollToEl(resultBox);
  }

  function paintResult(people) {
    const kids = people.filter((p) => isMinor(p, thisYear()));
    if (kids.length) {
      paintKids(people, kids);
    } else if (people.length === 2) {
      const nc = notCouple(people[0], people[1]);
      const r = scorePair(people[0], people[1], nc && nc.kind);
      const aspects = r.mode === 'aspects' ? r.aspects : [];
      const title = `${people[0].name} × ${people[1].name}`;
      const share = () => shareButton(title, r.total, r.label, aspects.length ? aspects.slice(0, 3).map((x) => `${x.title}（差 ${x.dev}°）`) : [r.story ? r.story.summary : '', ...(r.story ? r.story.tips : [])], nc ? '星盤合盤' : undefined);
      const ring = ringTo(h('div', { class: `score-ring ${scoreClass(r.total)}` }, h('b', { text: String(r.total) }), h('small', { text: r.label })), r.total);
      // 「紅線牽星」的圖（分數環就是中間的同心結）。情侶的結論是下面的老師解盤，這裡不再放一句；
      // 家人、朋友、同事沒有老師解盤，最關鍵的連結那句就是結論，留在圖下面
      const hero = h('div', { class: 'score-hero', style: { flexDirection: 'column', alignItems: 'stretch', gap: '6px' } },
        fateFigure(people, r.total, ring, !nc),
        nc ? h('p', { class: 'summary', text: aspects.length ? `最關鍵的連結：${aspects[0].text}` : r.story ? `${r.story.summary}${r.story.flavor}` : '' }) : null);
      const card = h('section', { class: 'card' }, h('h2', { text: title }), hero, nc ? share() : null);
      // 結論先講（V2 U9）：以前連線圖、對照表、四項分數、相位清單和存成圖卡都疊在第一張卡，老師怎麼看排在它下面，
      // 390 寬按下「開始配對」還要再滑兩屏才看到結論。推算的部分拆成有標題的卡，收進最下面的摺疊
      const masterBox = h('div', { class: 'master-box' });
      resultBox.append(...reveal([card, masterBox, processFold(processCards(people, r, aspects, nc && nc.kind), { key: 'match' })]));
      // 分數環轉完（1.3 秒）才亮一下分數那一塊；讀螢幕軟體念一次分數
      revealResult(hero, { delay: 1300 });
      announce(`${people[0].name}和${people[1].name}：${r.total} 分，${r.label}。`);
      if (nc) paintNotCouple(masterBox, nc);
      else paintMaster(masterBox, people, r, share).catch((err) => oops(masterBox, err, '老師怎麼看'));
      ctx.addHistory({ type: 'match', personId: null, title, summary: `${r.total} 分・${r.label}${aspects.length ? `。${aspects[0].title}` : r.story ? `。${r.story.summary}` : ''}` });
    } else {
      const g = scoreGroup(people);
      const pairs = [...g.pairs].sort((a, b) => b.total - a.total);
      const v = groupVerdict(g.pairs);
      const hero = h('div', { class: 'score-hero' }, ringTo(h('div', { class: `score-ring ${scoreClass(g.total)}` }, h('b', { text: String(g.total) }), h('small', { text: g.label })), g.total), h('p', { class: 'summary', text: v.text }));
      resultBox.append(...reveal([h(
        'section',
        { class: 'card' },
        h('h2', { text: `${people.length} 人合盤` }),
        hero,
        playWhenVisible(groupSky(people, g.pairs, v)),
        h('ol', { class: 'pairs' }, pairs.map((p) => h('li', { class: scoreClass(p.total) }, h('span', { text: `${p.a} × ${p.b}` }), h('b', { text: `${p.total}・${p.label}` })))),
        h('p', { class: 'hint', text: '最上面的分數是所有兩兩組合的平均，人數不同也能比較。' }),
        shareButton(`${people.length} 人合盤`, g.total, g.label, pairs.slice(0, 4).map((p) => `${p.a} × ${p.b}：${p.total}`)),
      )]));
      revealResult(hero, { delay: 1300 });
      announce(`${people.length} 人合盤：平均 ${g.total} 分，${g.label}。`);
      ctx.addHistory({ type: 'match', personId: null, title: `${people.length} 人合盤`, summary: `${g.total} 分・${g.label}；${pairs.map((p) => `${p.a}×${p.b} ${p.total}`).join('、')}` });
    }
  }

  /** 推算過程的卡：分數怎麼來的、兩個人的星（精準模式有連線圖）、逐條相位（只有精準模式）。kind：notCouple 的 kind，情侶是 null */
  function processCards(people, r, aspects, kind) {
    const [a, b] = people;
    // 兩人都在名單裡填了血型才加這一行；不計分（流行文化說法）。有孩子的不會走到這裡（paintKids）
    const bm = bloodMatch(a.bloodType, b.bloodType, 'work', kind);
    const rows = (a.natal ? ROWS : ROWS.slice(0, 1)).map(([key, label]) =>
      h('tr', {}, h('th', { scope: 'row', text: label }), h('td', { text: signText(a, key) }), h('td', { text: signText(b, key) })),
    );
    return [
      h('section', { class: 'card', id: 'match-score' },
        h('h2', { text: '分數怎麼來的' }),
        r.bands.filter((x) => x.available).map((x) => bandBar(x)),
        h('p', { class: 'hint', text: `計分依據：${r.basis}。` }),
        r.story ? h('p', { class: 'muted say', text: `太陽星座：${r.story.summary}${r.story.flavor}` }) : null,
        bm ? h('div', { class: 'point' }, h('span', { class: 'sys sys-血型', text: '血型' }), h('span', { text: `${bm.pair}：${bm.text}（流行文化說法，不計分）` })) : null),
      h('section', { class: 'card', id: 'match-signs' },
        h('h2', { text: aspects.length ? '兩張星盤的連線' : '兩個人的星座' }),
        aspects.length ? [
          playWhenVisible(synastryMap([a.name, b.name], aspects)),
          h('div', { class: 'fam-legend', 'aria-hidden': 'true' },
            h('span', { class: 'good', text: '互相加分' }), h('span', { class: 'mid', text: '有好有壞' }), h('span', { class: 'care', text: '容易摩擦' })),
        ] : null,
        h('div', { class: 'table-wrap' }, h('table', { class: 'compare' }, h('thead', {}, h('tr', {}, h('th', { text: '' }), h('th', { class: 'cmp-name', text: a.name }), h('th', { class: 'cmp-name', text: b.name }))), h('tbody', {}, rows)))),
      aspects.length ? h('section', { class: 'card', id: 'match-aspects' },
        h('h2', { text: '兩張星盤的主要相位' }),
        h('ul', { class: 'reasons' }, aspects.slice(0, 5).map(aspectLi)),
        aspects.length > 5 ? h('details', { class: 'more' }, h('summary', { text: `其他 ${aspects.length - 5} 個相位` }), h('ul', { class: 'reasons' }, aspects.slice(5).map(aspectLi))) : null) : null,
    ];
  }

  /** 一句話＋帶去別頁的按鈕。上下排：放同一列的話，字多、按鈕在 390 寬被擠成一個字一行（2026-12-22 截圖） */
  const goCard = (id, text, note, title = null) => h('section', { class: 'card', id },
    title ? h('h2', { text: title }) : null,
    h('p', { text }),
    h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn small', text: note.button, onclick: () => ctx.go(...note.go) })));

  /**
   * 選了自己和家人、朋友、同事：星盤分數照給，老師解盤（要不要交往、走向婚姻、約會告白的日子）不套上去，
   * 改說一聲去哪裡看。前一組還在算的八字合婚作廢（masterToken），不會晚一步畫上來
   */
  function paintNotCouple(box, nc) {
    masterToken += 1;
    const note = notCoupleNote(nc);
    fill(box, goCard('match-not-couple', note.text, note));
  }

  /** 有人未滿 18 歲：不給分、不畫紅線、不列相位，也不記進查詢紀錄（為什麼見 couple.js 的 minorNote） */
  function paintKids(people, kids) {
    masterToken += 1;
    const two = people.length === 2;
    const note = minorNote(kids.map(kidOf), (two && notCouple(people[0], people[1])?.kind) || 'family');
    resultBox.append(...reveal([goCard('match-minor', note.text, note, two ? `${people[0].name} × ${people[1].name}` : `${people.length} 人合盤`)]));
    announce(note.text);
  }

  /**
   * 「老師怎麼看」：先畫只用星盤的版本，八字合婚和兩人都順的日子算好再重畫（手機上約一兩百毫秒）。
   * 關係狀態只影響文字，切換時不重算。share：做「存成圖卡」的按鈕，放在老師解盤的卡底。
   */
  async function paintMaster(box, people, r, share) {
    const my = (masterToken += 1);
    const names = [people[0].name, people[1].name];
    let bazi = null;
    let watch = [];
    let days = null;
    let baziNote = null;
    // 依關係換的建議自己一張卡（#231）：收進老師解盤的「看完整解讀」，換關係時畫面上看不出變了什麼；
    // 整段留在外面，老師解盤又變成 2 屏多。選關係的按鈕和它換掉的建議放同一張，紅燈（保護自己）也不多藏一層。
    // 按鈕和紅燈只做一次、只換建議那一段：以前換一次關係就整張拆掉重做，按鈕從手指下跳走、鍵盤焦點也掉了
    const statusSeg = segmented({
      name: 'match-status',
      label: '你們現在的關係',
      value: status,
      options: STATUSES,
      onChange: (next) => {
        status = next;
        save('matchStatus', status);
        inPlace([() => statusSeg], draw);
      },
    });
    const pathBody = h('div');
    const notLovers = notLoversHint(people);
    const pathCard = h('section', { class: 'card', id: 'match-path' },
      cardHead(h, 'heart', '你們現在的關係', '選一個，下面的建議跟著換'),
      statusSeg,
      notLovers ? h('p', { class: 'hint', text: notLovers }) : null,
      pathBody,
      h('details', { class: 'more red-flags' },
        h('summary', { text: RED_FLAGS.title }),
        h('ul', { class: 'reasons' }, RED_FLAGS.items.map((t) => h('li', { class: 'tone-bad', text: t }))),
        h('p', { text: RED_FLAGS.note }),
        h('p', { class: 'say', text: RED_FLAGS.help })));
    let shown = null; // 現在畫著的老師解盤
    function draw() {
      if (my !== masterToken) return;
      const m = coupleReading({ astro: r, bazi, status, names, watch });
      fill(pathBody,
        h('h3', { text: m.path.title }),
        h('p', { text: m.path.lead }),
        h('ul', { class: 'reasons' }, m.path.checklist.map((t) => h('li', { class: 'tone-info', text: t }))),
        h('p', { class: 'gold', text: m.path.rule }),
        m.path.help ? h('p', { class: 'say', text: m.path.help }) : null);
      const extra = [
        m.thisYear.length ? [h('h3', { text: '今年要多體諒對方的地方' }), h('ul', { class: 'reasons' }, m.thisYear.map((t) => h('li', { class: 'tone-info', text: t })))] : null,
        days ? [
          h('h3', { text: '兩個人都順的日子（約會、告白、重要的談話）' }),
          days.length
            ? h('ul', { class: 'reasons' }, days.map((d) => h('li', { class: 'tone-good' }, h('b', { text: d.label }), h('span', { text: `　${d.reasons.map((x) => x.text).join('；') || '兩人都順'}` }))))
            : h('p', { class: 'muted small', text: '接下來 45 天沒有兩個人都順的日子：重要的事挑其中一人順的日子，另一人多包容。' }),
          h('p', { class: 'muted small', text: '看兩人各自的流日沖合、農民曆宜忌；只有一個人填生日的話，到「運勢 → 挑日子」看自己的。' }),
        ] : null,
      ];
      const both = people.every((p) => p.input);
      const next = masterCard({
        // 選名單的人：期間寫在副標、不另外多一行「看的是」，多那一行就 1.63 屏，超過 1.6 屏的上限
        sub: both ? `${spanLine(m.points)}：${bazi ? '星盤＋八字' : '星盤合盤'}` : '只看太陽星座；用「精準」選有生日的人，會加上八字合婚',
        span: !both,
        badge: { text: m.levelLabel, cls: m.level === 'great' || m.level === 'good' ? 'good' : m.level === 'hard' ? 'danger' : 'alt' },
        verdict: m.verdict,
        points: m.points,
        closing: m.closing,
        why: m.why,
        remedies: m.remedies,
        boosts: m.boosts,
        lead: baziNote ? [h('p', { class: 'muted small', text: baziNote })] : [],
        extra,
        basis: basisText(matchBasis({ full: both, bazi: !!bazi, untimed: people.filter((p) => p.input && !p.input.time).map((p) => p.name) }), ctx.getSettings()),
        combos: m.combos,
        tail: share(),
        onGo: (view, opts) => ctx.go(view, opts),
        // 換關係會連老師解盤一起重畫（搭配看、今年要多體諒跟著換）：打開的完整解讀照樣開著，不然上面突然縮短、畫面跳走
        fullOpen: !!box.querySelector('details.master-full')?.open,
      });
      if (shown) shown.replaceWith(next);
      else fill(box, next, pathCard);
      shown = next;
    }
    draw();
    if (!people.every((p) => p.input)) return;
    try {
      const [B, F, FM, T] = await Promise.all([import('../core/bazi.js'), import('../core/fengshui.js'), import('../core/family.js'), import('../core/choose-days.js')]);
      const settings = ctx.getSettings();
      const today = zoneToday(DEFAULT_TZ);
      const ms = people.map((p, i) => {
        const bz = B.buildBazi(p.input, { gender: p.gender || null, sect: settings.sect, solarTime: settings.solarTime, today });
        if (!bz.ok) return null;
        return FM.memberOf({ id: String(i), name: p.name, gender: p.gender || '', bazi: bz, ys: B.yongShen(bz), kua: p.gender ? F.personalDirections(p.input.date, p.gender) : null, year: today.y });
      });
      if (!ms.every(Boolean)) throw new Error('生日資料不完整');
      bazi = { pair: FM.pairOf(ms[0], ms[1], names[0], names[1]), a: ms[0], b: ms[1] };
      watch = FM.familyOverview(ms, today.y).watch;
      const pick = (m, i) => T.chooseDays('love', { from: today, days: 45, bazi: m.bazi, natal: people[i].natal, gender: m.gender || null }).days;
      days = sharedDays(pick(ms[0], 0), pick(ms[1], 1), 3, names);
    } catch (err) {
      // 八字算不出來（資料不完整、日期超出曆法範圍）：只用星盤，不讓整個配對失敗，但要說出來（不默默少一塊）。
      // 檔案下載不到是另一回事：叫人去檢查生日，怎麼看都是對的
      bazi = null;
      days = null;
      baziNote = failureText(err, '八字合婚這次沒算出來，先只看星盤；到「我的」確認兩個人的生日資料是否完整。', { net: '八字合婚的檔案下載不到，先只看星盤；確認網路後重新開啟 App，再配一次。' });
    }
    draw();
  }

  /**
   * 兩人的「紅線牽星」：兩顆命星（名字、太陽星座）各牽一條月老紅線到中間的同心結——就是分數環；
   * 月老紅線只牽情侶（lovers），家人、朋友、同事牽金線；
   * 分數越高線拉得越緊、越低垂得越鬆（幾何在 js/core/fate-thread.js）。
   * 樣式全寫在元素上、動畫借星盤連線圖現成的 fam-pop（星彈出來）和 fam-draw（線一路畫過去）：
   * 配對是用到才載入，app.css 是第一次打開就要下載的，不為一張圖加大。
   * 圖、名字只是裝飾（名字在標題、星座在下面的表格都有），對讀螢幕軟體藏起來；分數環照樣念得到。
   * 紅線畫到環的正中心、環鋪卡片底色蓋住線頭：環是固定 92px、圖跟著卡片寬度縮放，環邊在圖上的位置每支手機都不一樣，
   * 畫到中心才在任何寬度都剛好「牽進」環裡，不會差一截或露出一截。
   */
  function fateFigure(people, total, ring, lovers) {
    const L = fateLayout(total);
    const [line, haze] = lovers ? ['var(--fate-red)', 'var(--fate-glow)'] : ['var(--gold)', 'var(--accent-soft)'];
    const pct = (v, of) => `${(v / of) * 100}%`;
    Object.assign(ring.style, { position: 'absolute', left: pct(L.knot.x, L.w), top: pct(L.knot.y, L.h), transform: 'translate(-50%, -50%)', background: 'var(--card)' });
    ring.classList.add('fate-knot');
    const halo = nextId('fate-halo');
    const glow = nextId('fate-glow');
    // 光暈用放射漸層（中心亮、往外淡掉），不用 filter 模糊：手機上很耗電。結的光暈裡面六成會被分數環蓋住，從環邊開始亮
    const radial = (id, color, stops) => s('radialGradient', { id }, stops.map(([offset, alpha]) => s('stop', { offset: String(offset), style: { stopColor: color, stopOpacity: String(alpha) } })));
    const sky = s('svg', { viewBox: `0 0 ${L.w} ${L.h}`, class: 'fate-sky', 'aria-hidden': 'true', style: { display: 'block', width: '100%', height: 'auto', overflow: 'visible' } },
      s('defs', {}, radial(halo, 'var(--gold)', [[0.6, 0.32], [1, 0]]), radial(glow, 'var(--gold-2)', [[0, 0.6], [1, 0]])),
      L.dust.map((d, i) => s('circle', { cx: d.x, cy: d.y, r: d.r, class: 'fam-pop', style: { fill: 'var(--star)', animationDelay: `${i * 60}ms` } })),
      s('circle', { cx: L.knot.x, cy: L.knot.y, r: L.halo, fill: `url(#${halo})`, class: 'fam-pop fate-halo', style: { animationDelay: '0.5s' } }),
      // 每條線兩層：底下寬而淡的一層是光暈（不用 filter 模糊：手機上很耗電），上面是線本身；兩條同時從星往結畫過去
      L.threads.map((t) => [
        s('path', { d: t.d, pathLength: 1, class: 'fam-edge fate-thread glow', style: { fill: 'none', stroke: haze, strokeWidth: '6' } }),
        s('path', { d: t.d, pathLength: 1, class: 'fam-edge fate-thread', style: { fill: 'none', stroke: line, strokeWidth: '2.2' } }),
      ]),
      L.stars.map((p, i) => s('g', { class: 'fam-pop fate-star', style: { '--i': String(i) } },
        s('circle', { cx: p.x, cy: p.y, r: L.starR, fill: `url(#${glow})` }),
        s('path', { d: sparklePath(p.x, p.y, 9), style: { fill: 'var(--gold-2)' } }))));
    // 名字、星座在圖上方另起一列，不截短：名字最多 20 個字，放不下就換行、整個顯示
    // （截短的話全名只剩標題看得到；2026-12-10 版面稽核在長名字的快照抓到）。
    // 這一列至少和圖頂端預留的名字帶（FATE.nameBand）一樣高，圖再用負的上邊距疊回那一帶：名字短時名字就在星的正上方，
    // 名字換成好幾行時這一列長高、把圖往下推，不會壓到星、線和環。padding、margin 的 % 都照寬度算，圖等比例縮放，每種寬度都對得上
    const band = pct(FATE.nameBand, FATE.w);
    const wrap = { display: 'block', overflowWrap: 'break-word' };
    const label = (person) => h('div', { class: 'fate-name', 'aria-hidden': 'true', style: { width: pct(FATE.starX * 2, 1), textAlign: 'center', lineHeight: '1.3' } },
      h('b', { text: person.name, style: { ...wrap, fontSize: '14px', color: 'var(--text)' } }),
      h('small', { text: signLabel(person.natal ? signOptions(person.natal, 'Sun') : [person.sunSign]), style: { ...wrap, fontSize: '12px', color: 'var(--muted)' } }));
    // 中間那個空的 span 撐出名字帶的高度（夾在兩欄中間，左右兩欄才會貼著兩邊）
    const names = h('div', { class: 'fate-names', style: { position: 'relative', zIndex: '1', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' } },
      label(people[0]), h('span', { style: { width: '0', paddingTop: band } }), label(people[1]));
    // 分數環用 % 定在結上，參考的是這一層（和圖一樣大），不是含名字列的整張圖
    const stage = h('div', { style: { position: 'relative', marginTop: `-${band}` } }, sky, ring);
    return playWhenVisible(h('div', { class: 'fate', style: { width: '100%', maxWidth: '340px', margin: '0 auto' } }, names, stage));
  }

  /**
   * 三到五人的「星宿圖」：每個人一顆星排在軌道上，兩兩連線；線越粗越合，顏色和下面清單的分數同一套
   * （綠＝很合、橘黃＝還不錯、橘＝要磨合、紅＝挑戰多）。最合的先畫。逐對的分數在下面的清單。
   */
  function groupSky(people, pairsInOrder, { best, worst }) {
    const C = constellation(people.map((p) => p.name), pairsInOrder.map((p) => p.total));
    const TONE = { 'lv-high': 'var(--c-positive)', 'lv-mid': 'var(--c-caution)', 'lv-low': 'var(--c-low)', 'lv-poor': 'var(--c-risk)' };
    const order = [...C.edges].sort((a, b) => b.score - a.score);
    const glow = nextId('sky-glow');
    return s('svg', { viewBox: `0 0 ${C.w} ${C.h}`, class: 'fam-map group-sky', role: 'img', 'aria-label': `${people.length} 人的星宿圖：最合的是${best.a}和${best.b}（${best.total} 分），最需要磨合的是${worst.a}和${worst.b}（${worst.total} 分）。線越粗越合，各組分數在下面的清單。` },
      s('defs', {}, s('radialGradient', { id: glow },
        s('stop', { offset: '0', style: { stopColor: 'var(--gold-2)', stopOpacity: '0.6' } }),
        s('stop', { offset: '1', style: { stopColor: 'var(--gold-2)', stopOpacity: '0' } }))),
      s('circle', { cx: C.cx, cy: C.cy, r: C.r, class: 'fam-orbit' }),
      order.map((e, i) => s('line', { x1: e.x1, y1: e.y1, x2: e.x2, y2: e.y2, pathLength: 1, class: 'fam-edge', style: { '--i': String(i), stroke: TONE[scoreClass(e.score)], strokeWidth: String(e.width) } })),
      // 每個人是一顆有光暈的星（和兩人圖的命星同一個樣子），名字在星的外側
      C.stars.map((st, i) => s('g', { class: 'fam-pop sky-star', style: { '--i': String(i) } },
        s('circle', { cx: st.x, cy: st.y, r: C.dot * 2, fill: `url(#${glow})` }),
        s('path', { d: sparklePath(st.x, st.y, C.dot + 1), style: { fill: 'var(--gold-2)' } }),
        s('text', { x: st.label.x, y: st.label.y, 'text-anchor': st.label.anchor, class: 'fam-name', style: { fontSize: `${C.font}px` }, text: st.label.text }))));
  }

  // 一個相位：哪兩顆星、差幾度（越小越強）、白話；沒有出生時間而不確定的標「可能」
  /**
   * 兩張星盤的連線圖：左邊一排是第一位的 7 顆星、右邊是第二位的，有相位就連一條線（綠＝加分、橘黃＝有好有壞、紅＝容易摩擦），
   * 最重要的 10 條依重要性一條條畫出來（捲到才畫，最重要的 3 條畫粗）。逐條的說明在下面的相位清單，圖是讓人一眼看出連在哪裡。
   */
  function synastryMap(names, aspects) {
    const W = 320;
    const top = 44;
    const gap = 30;
    const H = top + gap * (SYN_BODIES.length - 1) + 18;
    const xa = 86;
    const xb = W - 86;
    const yOf = (k) => top + gap * SYN_BODIES.indexOf(k);
    const shown = aspects.slice(0, 10);
    const used = { a: new Set(shown.map((x) => x.x)), b: new Set(shown.map((x) => x.y)) };
    const TONE = { good: 'good', mixed: 'mid', hard: 'care' };
    const short = (n) => (n.length > 6 ? `${n.slice(0, 5)}…` : n);
    const col = (side, x) => SYN_BODIES.map((k, i) => s('g', { class: 'fam-pop', style: { '--i': String(i) } },
      s('circle', { cx: x, cy: yOf(k), r: used[side].has(k) ? 6 : 4, class: 'fam-dot', style: { color: used[side].has(k) ? 'var(--gold)' : 'var(--hairline-strong)' } }),
      s('text', { x: side === 'a' ? x - 12 : x + 12, y: yOf(k), dy: '0.36em', 'text-anchor': side === 'a' ? 'end' : 'start', class: 'fam-sub', text: SYN_NAME[k] })));
    const count = (tone) => shown.filter((x) => x.tone === tone).length;
    return legible(s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'fam-map syn-map', role: 'img', 'aria-label': `兩張星盤的連線圖：${shown.length} 條主要相位，互相加分 ${count('good')} 條、容易摩擦 ${count('hard')} 條、有好有壞 ${count('mixed')} 條。逐條說明在下面的相位清單。` },
      s('text', { x: xa, y: 16, 'text-anchor': 'middle', class: 'fam-name', text: short(names[0]) }),
      s('text', { x: xb, y: 16, 'text-anchor': 'middle', class: 'fam-name', text: short(names[1]) }),
      shown.map((x, i) => s('line', { x1: xa + 7, y1: yOf(x.x), x2: xb - 7, y2: yOf(x.y), pathLength: 1, class: `fam-edge ${TONE[x.tone] || 'mid'}`, style: { '--i': String(i), strokeWidth: i < 3 ? '3' : '1.8' } })),
      col('a', xa),
      col('b', xb)));
  }

  function aspectLi(x) {
    return h('li', { class: x.tone === 'good' ? 'tone-good' : x.tone === 'hard' ? 'tone-bad' : 'tone-info' },
      h('b', { text: x.title }),
      h('span', { class: 'muted small', text: `（差 ${x.dev}°${x.certain ? '' : '・可能'}）` }),
      h('div', { text: x.text }));
  }

  function bandBar(b) {
    const pct = Math.round((b.score / b.max) * 100);
    return h(
      'div',
      { class: `bar ${scoreClass(pct)}` },
      h('div', { class: 'bar-head' }, h('span', { text: b.label }), h('b', { text: `${b.score}/${b.max}` })),
      h('div', { class: 'bar-track' }, h('div', { class: 'bar-fill', style: { width: `${Math.max(3, pct)}%` } })),
    );
  }

  function shareButton(title, score, label, lines, subtitle = '星座配對') {
    return h('div', { class: 'actions' }, h('button', {
      type: 'button',
      class: 'btn',
      text: '存成圖卡',
      // multi：匿名時每個人換成 A、B…（只換成「某人」會看不出相位是誰的行星）
      onclick: () => ctx.share({ title, subtitle, big: String(score), bigScore: score, bigLabel: label, lines: lines.filter(Boolean), multi: true }, 'match.png'),
    }));
  }

  ctx.onProfile(() => {
    initPeople();
    clear(resultBox);
    render();
  });
  initPeople();
  render();
}
