// 「我的」：目前查看的人＋本命星盤、家人朋友名單、查詢紀錄、備份與隱私。
// 所有資料只存在這支手機；備份檔由使用者自己匯出保存。

import { h, clear, fill, segmented } from '../ui/dom.js';
import { createBirthForm, describeRaw } from '../ui/birthform.js';
import { buildNatal, describePlacement, describeBirth } from '../core/natal.js';
import { SIGNS, ELEMENTS, MODALITIES, formatDegree, ASPECT_PLAIN, ASPECT_TOT, elementBalance } from '../core/zodiac.js';
import { BODY_NAME } from '../core/astro.js';
import { newId, RELATIONS, relationLabel, ALT_NAME_KINDS, HISTORY_LABEL } from '../core/records.js';
import { HOUR_SLOTS } from '../core/hour-windows.js';
import { askOrientation } from '../ui/orientation.js';
import { illustration } from '../ui/illustration.js';
import { inPlace } from '../ui/in-place.js';
import { reloadCard } from '../ui/fold.js';
import { failureText, STALE_TEXT } from '../ui/stale-module.js';
import { zoneToday, DEFAULT_TZ } from '../core/tz.js';
import { lifeAt } from '../core/life-stage.js';

const HISTORY_SHOWN = 50;

export function mountMe(root, ctx) {
  let editing = null; // null | { id?:string, self?:boolean }
  let displayOpen = false; // 「顯示與動畫」開著沒有：改設定整頁會重畫，不記的話每改一項就收起來

  function render() {
    clear(root);
    const people = ctx.getPeople();
    const active = ctx.getActive();
    if (!people.length) {
      if (ctx.getUnread().length) root.append(h('section', { class: 'card' }, unreadNote()));
      root.append(renderPersonForm({ self: true }, true));
      root.append(renderDisplay(), renderBackup());
      return;
    }
    if (editing) root.append(renderPersonForm(editing, false));
    if (active) root.append(activeCard(active));
    root.append(renderPeople(people, active), renderHistory(), renderDisplay(), renderBackup());
  }

  // 匯出匯入的畫面：打開「備份與隱私」才載入。載入過就直接呼叫，iPhone 的分享面板才會在點擊當下出現
  let ioMod = null;
  function withIo(fn, quiet = false) {
    const fail = (err) => {
      if (quiet) return; // 預先載入失敗不用講：真的按按鈕時會再載一次，那時才說明
      const text = failureText(err, '這個動作沒有完成，請再試一次；一直不行請把 App 從多工畫面往上滑掉再打開。', { net: STALE_TEXT.fetch });
      if (text) ctx.toast(text);
    };
    if (ioMod) return Promise.resolve(fn(ioMod)).catch(fail);
    return import('../ui/backup-io.js').then((m) => { ioMod = m; return fn(m); }).catch(fail);
  }

  // ── 新增／編輯一個人
  function renderPersonForm(target, first) {
    const person = target.id ? ctx.getPeople().find((p) => p.id === target.id) : null;
    const form = createBirthForm({
      initial: person ? person.raw : null,
      withName: true,
      withGender: true,
      name: person ? person.name : first ? '我' : '',
      gender: person ? person.gender : '',
    });
    // 進階欄位：本名（姓名學用）與多胞胎出生順序
    const fullNameInput = h('input', { type: 'text', maxlength: 6, value: person?.fullName || '', 'aria-label': '本名（姓名學用）', placeholder: '例如：王小明（可不填）' });
    const bloodSel = h('select', { 'aria-label': '血型' }, h('option', { value: '', text: '不知道／不填' }), ['A', 'B', 'O', 'AB'].map((t) => h('option', { value: t, text: `${t} 型` })));
    bloodSel.value = person?.bloodType || '';
    const orderSel = h('select', { 'aria-label': '多胞胎出生順序' }, h('option', { value: '0', text: '不是多胞胎' }), [1, 2, 3, 4, 5].map((n) => h('option', { value: String(n), text: `多胞胎・第 ${n} 個出生` })));
    orderSel.value = String(person?.birthOrder || 0);
    // 和我的關係：「我」自己不用填；家人關係會用它挑命盤上要看的六親與宮位
    const isSelf = person ? person.self : !!target.self;
    const relationSel = isSelf ? null : h('select', { 'aria-label': '和我的關係' }, h('option', { value: '', text: '不填' }), RELATIONS.map((r) => h('option', { value: r.id, text: r.label })));
    if (relationSel) relationSel.value = person?.relation || '';
    // 藝名、筆名、常用名：和姓名分析的「藝名、筆名」卡存在同一欄（altNames），兩邊都能改
    const altRows = (person?.altNames || []).map((a) => ({ kind: a.kind, name: a.name }));
    const altBox = h('div', { class: 'alt-names' });
    const paintAlts = (focusLast = false) => {
      fill(altBox,
        altRows.map((row, i) => {
          const kind = h('select', { 'aria-label': `第 ${i + 1} 個名字的種類`, onchange: (e) => { row.kind = e.target.value; } }, ALT_NAME_KINDS.map((k) => h('option', { value: k, text: k })));
          kind.value = row.kind;
          return h('div', { class: 'alt-row' }, kind,
            h('input', { type: 'text', maxlength: 6, value: row.name, 'aria-label': `第 ${i + 1} 個藝名或筆名`, placeholder: '例如：王明星', oninput: (e) => { row.name = e.target.value; } }),
            h('button', { type: 'button', class: 'link danger', text: '移除', 'aria-label': `移除第 ${i + 1} 個名字`, onclick: () => { altRows.splice(i, 1); paintAlts(); } }));
        }),
        altRows.length < 3
          ? h('button', { type: 'button', class: 'btn ghost small', text: '＋ 加藝名或筆名', onclick: () => { altRows.push({ kind: ALT_NAME_KINDS[0], name: '' }); paintAlts(true); } })
          : h('p', { class: 'hint', text: '最多 3 個。' }));
      if (focusLast) altBox.querySelectorAll('.alt-row input')[altRows.length - 1]?.focus();
    };
    paintAlts();
    const advanced = h(
      'details',
      { class: 'more', open: !!(person && (person.fullName || person.birthOrder || person.bloodType || person.altNames?.length)) },
      h('summary', { text: '進階：本名、藝名、血型、多胞胎（可不填）' }),
      h('div', { class: 'field' }, h('span', { class: 'field-label', text: '本名（給姓名分析用，暱稱照上面填）' }), fullNameInput),
      h('div', { class: 'field' }, h('span', { class: 'field-label', text: '藝名、筆名、常用名（姓名分析會和本名並排比較）' }), altBox),
      h('div', { class: 'field' }, h('span', { class: 'field-label', text: '血型' }), bloodSel),
      h('div', { class: 'field' }, h('span', { class: 'field-label', text: '多胞胎' }), orderSel),
      h('p', { class: 'hint', text: '同一天出生的多胞胎，八字與生命靈數會一樣；出生時間（精確到分）、本名與出生順序能區分彼此。' }),
    );
    const saveBtn = h('button', { type: 'button', class: 'btn primary', text: '計算並儲存' });
    const submit = async () => {
      if (saveBtn.disabled) return;
      saveBtn.disabled = true;
      saveBtn.textContent = '計算中…';
      try {
        await save();
      } finally {
        saveBtn.disabled = false;
        saveBtn.textContent = '計算並儲存';
      }
    };
    saveBtn.addEventListener('click', submit);
    const save = async () => {
      const r = await form.read();
      if (!r.ok) return ctx.toast(r.error);
      const natal = buildNatal(r.value);
      if (!natal.ok) {
        if (natal.needFold) form.askFold(natal.options, submit);
        else ctx.toast(natal.error);
        return;
      }
      const fullName = fullNameInput.value.trim();
      if (fullName && !/^\p{Script=Han}{2,6}$/u.test(fullName)) return ctx.toast('本名請輸入 2～6 個中文字，或留空');
      const altNames = [];
      for (const row of altRows) {
        const v = row.name.trim();
        if (!v) continue; // 空白的列當成沒填
        if (!/^\p{Script=Han}{2,6}$/u.test(v)) return ctx.toast(`「${v}」請輸入 2～6 個中文字，或按「移除」`);
        altNames.push({ kind: row.kind, name: v });
      }
      // 先帶上原本的資料再蓋表單的欄位：名單整筆覆蓋儲存，不帶的話掌紋結果這類別處存的欄位會被洗掉。
      // 用存檔這一刻名單上的那一筆，不用打開表單時的：表單開著時在卡片寫的喜好筆記，才不會被蓋回舊的
      const latest = person ? ctx.getPeople().find((x) => x.id === person.id) || person : null;
      const saved = ctx.savePerson(
        { ...(latest || {}), id: person ? person.id : newId('p'), name: form.getName() || '未命名', gender: form.getGender(), self: isSelf, relation: relationSel ? relationSel.value : '', fullName, altNames, bloodType: bloodSel.value, birthOrder: Number(orderSel.value), raw: form.toRaw(), createdAt: person?.createdAt },
        // 只有第一次輸入、或編輯正在查看的人時才切換；新增家人不搶走「我」的位置（運勢預設看自己）
        { activate: first || (person && person.id === ctx.getActive()?.id) },
      );
      if (!saved.ok) return ctx.toast(saved.error);
      editing = null;
      ctx.toast('已儲存在這支手機');
      render();
    };
    return h(
      'section',
      // 表單不放名詞白話：第一次打開時「看不懂的名詞」排在「輸入你的生日」上面，很怪（介面健檢 P4-1）
      { class: 'card', 'data-no-glossary': '' },
      // 第一次打開：標題和一句話在右、望遠鏡小圖在左（橫排，不把表單往下擠）
      first
        ? h('div', { class: 'illo-row' }, illustration('welcome'), h('div', {}, h('h2', { text: '輸入你的生日' }), h('p', { class: 'hint', text: '資料只存在這支手機，不會上傳。' })))
        : [h('h2', { text: person ? `編輯：${person.name}` : '新增家人朋友' }), h('p', { class: 'hint', text: '資料只存在這支手機，不會上傳。' })],
      form.el,
      relationSel ? h('div', { class: 'field' }, h('span', { class: 'field-label', text: '和我的關係（看家人之間怎麼互相影響）' }), relationSel) : null,
      advanced,
      h(
        'div',
        { class: 'actions' },
        saveBtn,
        first ? null : h('button', { type: 'button', class: 'btn ghost', text: '取消', onclick: () => { editing = null; render(); } }),
      ),
    );
  }

  /** 星盤算到一半出錯只壞這一張：下面的名單、備份要留著，才能改生日、換人、把資料帶走 */
  function activeCard(person) {
    try {
      return renderActive(person);
    } catch (err) {
      return reloadCard(err, `${person.name}的星盤`) || '';
    }
  }

  // ── 目前查看的人
  function renderActive(person) {
    const natal = ctx.natalOf(person);
    const people = ctx.getPeople();
    const switcher = h(
      'select',
      { 'aria-label': '切換查看的人', onchange: (e) => ctx.setActive(e.target.value) },
      people.map((p) => h('option', { value: p.id, text: p.self ? `${p.name}（我）` : p.name })),
    );
    switcher.value = person.id;
    const head = h('div', { class: 'person-switch' }, h('span', { class: 'muted', text: '正在看' }), switcher);
    if (!natal) {
      return h('section', { class: 'card' }, head, h('p', { class: 'warn', text: '這個人的生日資料不完整，請按「編輯」重新儲存。' }));
    }
    const sun = SIGNS[natal.sun.sign];
    const placements = [describePlacement('太陽', natal.sun), describePlacement('月亮', natal.moon)];
    if (natal.rising !== undefined) placements.push(`上升：${SIGNS[natal.rising].name}`);
    const lunarLine = h('li', { class: 'muted', text: '農曆：計算中…' });
    Promise.all([import('../core/calendar.js'), import('../core/bazi.js')])
      .then(([{ solarToLunar }, { buildBazi }]) => {
        const l = solarToLunar(natal.date);
        // 屬什麼和每一頁同一個；立春到過年之間出生的人，第一次在這裡看到就把兩種算法講清楚
        const { name, note } = buildBazi(ctx.inputOf(person)).zodiac;
        lunarLine.textContent = `農曆：${l.yearGanZhi}年 ${l.monthName}${l.dayName}・生肖${name}${note && `（${note}）`}`;
        lunarLine.className = '';
      })
      .catch(() => {
        lunarLine.textContent = '農曆：載入失敗，請檢查網路後重新開啟';
      });

    const notes = [];
    if (natal.cusp) notes.push(natal.cusp);
    if (!natal.sun.certain) notes.push('出生那天太陽換星座；補上出生時間就能確定是哪一座。');
    if (natal.mode === 'date-only' && !natal.moon.certain) notes.push('月亮在出生當天換星座，補上出生時間可確定。');
    notes.push(...natal.warnings);

    return h(
      'section',
      { class: 'card result', id: 'me-natal' },
      head,
      h(
        'div',
        { class: 'hero' },
        h('div', { class: 'glyph', 'aria-hidden': 'true', text: sun.glyph }),
        h(
          'div',
          {},
          h('div', { class: 'hero-title', text: natal.sun.certain ? sun.name : `${SIGNS[natal.sun.options[0]].name} / ${SIGNS[natal.sun.options[1]].name}` }),
          h('div', { class: 'hero-sub', text: `${ELEMENTS[sun.element].name}・${MODALITIES[sun.modality]}星座・${sun.range}` }),
        ),
      ),
      h('ul', { class: 'plain' }, placements.map((t) => h('li', { text: t })), lunarLine),
      // 上升差幾分鐘就換星座（宮位全部差一格）和八字的交界提醒一樣放在外面，不收進「說明」
      natal.risingEdge ? h('p', { class: 'warn', text: natal.risingEdge.text }) : null,
      notes.length ? h('details', { class: 'more' }, h('summary', { text: `說明（${notes.length}）` }), notes.map((t) => h('p', { class: 'hint', text: t }))) : null,
      natal.mode === 'timed' ? renderChart(natal) : renderRanges(natal),
      natal.mode === 'timed' ? renderBalance(natal) : null,
      natal.mode === 'timed' && natal.aspects.length ? renderAspects(natal) : null,
      h(
        'div',
        { class: 'actions' },
        h('button', { type: 'button', class: 'btn primary', text: '看今天的運勢', onclick: () => ctx.go('today') }),
        h('button', { type: 'button', class: 'btn', text: '命盤解讀', onclick: () => ctx.go('destiny') }),
        h('button', {
          type: 'button',
          class: 'btn',
          text: '看現在的天空（AR）',
          // iPhone 的方向權限要在點擊當下要；AR 的程式（畫布、相機）和樣式表按了才載入，不拖慢開 App
          onclick: () => askOrientation()
            .then((st) => import('../ui/ar-sky.js').then((m) => m.arSkyReady().then(() => m.openArSky({ natalSign: natal.sun.certain ? natal.sun.sign : null, orientation: st, toast: ctx.toast }))))
            .catch((err) => {
              // 換版到一半（新舊檔案混在一起）會先自動重新載入一次；真的下載不到才請人連網路
              const text = failureText(err, 'AR 星空沒有載入成功，請再按一次。', { net: 'AR 星空需要網路下載一次：連上網路後再試一次。' });
              if (text) ctx.toast(text);
            }),
        }),
        h('button', {
          type: 'button',
          class: 'btn',
          text: '存成圖卡',
          onclick: () => ctx.share({
            title: `${person.name}的星盤：${natal.sun.certain ? sun.name : '太陽換座日'}`,
            subtitle: describeBirth(natal, person.raw.era),
            private: ['subtitle'], // 出生日期、時間、地點：匿名時拿掉
            big: sun.glyph,
            bigLabel: natal.sun.certain ? sun.name : '',
            lines: placements,
          }, 'my-chart.png'),
        }),
      ),
    );
  }

  function renderChart(natal) {
    const rows = Object.values(natal.positions).map((p) =>
      h('tr', {}, h('th', { scope: 'row', text: p.name }), h('td', { text: `${SIGNS[p.sign].short} ${formatDegree(p.lon)}` }), h('td', { text: p.house ? `${p.house} 宮` : '—' }), h('td', { text: p.retrograde ? '逆行' : '' })),
    );
    if (natal.angles) {
      rows.push(
        h('tr', {}, h('th', { scope: 'row', text: '上升' }), h('td', { text: `${SIGNS[Math.floor(natal.angles.ASC / 30)].short} ${formatDegree(natal.angles.ASC)}` }), h('td', { text: '1 宮' }), h('td', {})),
        h('tr', {}, h('th', { scope: 'row', text: '天頂' }), h('td', { text: `${SIGNS[Math.floor(natal.angles.MC / 30)].short} ${formatDegree(natal.angles.MC)}` }), h('td', {}), h('td', {})),
      );
    }
    return h(
      'details',
      { class: 'more' },
      h('summary', { text: '完整星盤（10 顆行星）' }),
      h('div', { class: 'table-wrap' }, h('table', { class: 'chart' }, h('thead', {}, h('tr', {}, h('th', { text: '行星' }), h('th', { text: '星座' }), h('th', { text: '宮位' }), h('th', { text: '' }))), h('tbody', {}, rows))),
      h('p', { class: 'hint', text: `熱帶黃道・${natal.houses ? natal.houses.system : '未算宮位'}・時區 ${natal.tz}（${natal.offsetLabel}）` }),
    );
  }

  const isTot = (natal) => lifeAt(natal.date.y, zoneToday(DEFAULT_TZ).y) === 'tot';
  function renderBalance(natal) {
    const b = elementBalance(natal, isTot(natal));
    return h('details', { class: 'more' },
      h('summary', { text: `元素與模式（${Object.entries(b.el).map(([k, v]) => `${ELEMENTS[k].short} ${v}`).join('・')}）` }),
      h('ul', { class: 'plain' }, b.lines.map((t) => h('li', { text: t }))),
      h('p', { class: 'hint', text: `十顆行星${natal.angles ? '加上升' : ''}共 ${b.total} 個點，每個算一票；開創 ${b.md.cardinal}、固定 ${b.md.fixed}、變動 ${b.md.mutable}。` }));
  }

  function renderRanges(natal) {
    const items = Object.values(natal.ranges).map((r) => h('li', { text: `${r.name}：${r.signs.map((s) => SIGNS[s].name).join(' → ')}` }));
    return h('details', { class: 'more' }, h('summary', { text: '出生當天各行星的可能星座' }), h('ul', { class: 'plain' }, items));
  }

  // 只列有個人行星（日、月、水、金、火）參與的相位：外行星彼此之間的相位（例如天王星合海王星）同一年出生的人都一樣，
  // 以前照容許度排，常常第一條就是它。太陽、月亮的相位排前面，再看容許度。
  const PERSONAL_RANK = { Sun: 0, Moon: 0, Mercury: 1, Venus: 1, Mars: 1 };
  function renderAspects(natal) {
    const rank = (a) => Math.min(PERSONAL_RANK[a.a] ?? 9, PERSONAL_RANK[a.b] ?? 9);
    const personal = natal.aspects.filter((a) => rank(a) < 9).sort((x, y) => rank(x) - rank(y) || x.orb - y.orb);
    const plain = isTot(natal) ? { ...ASPECT_PLAIN, ...ASPECT_TOT } : ASPECT_PLAIN;
    const items = personal.slice(0, 12).map((a) => h('li', {}, h('b', { text: `${BODY_NAME[a.a]} ${a.name} ${BODY_NAME[a.b]}` }), h('span', { class: 'muted', text: `（容許度 ${a.orb.toFixed(1)}°）` }), h('div', { class: 'small', text: plain[a.name] || '' })));
    return h('details', { class: 'more' }, h('summary', { text: `主要相位（${personal.length}）` }), h('ul', { class: 'plain' }, items),
      h('p', { class: 'hint', text: '只列太陽、月亮、水星、金星、火星參與的相位；外行星彼此之間的相位，同一年出生的人幾乎都一樣，所以不列。' }));
  }

  // ── 名單
  /** 手機裡有、卻讀不出來的人：不能默默不見。原始資料照樣留著，按了才真的刪 */
  function unreadNote() {
    const names = ctx.getUnread();
    if (!names.length) return null;
    const who = `${names.length} 個人（${names.join('、')}）`;
    return h('div', {},
      h('p', { class: 'warn', text: `有 ${who}的資料讀不出來，沒有列出來。原始資料還留在這支手機裡：從備份匯入或重新加一次都可以，也請截圖回報。` }),
      h('button', { type: 'button', class: 'link danger', text: '刪掉讀不出來的', onclick: () => { if (window.confirm(`確定要從這支手機刪除讀不出來的 ${who}？`)) ctx.dropUnread(); } }));
  }

  function renderPeople(people, active) {
    return h(
      'section',
      { class: 'card', id: 'me-people' },
      h('h2', { text: `名單（${people.length}）` }),
      unreadNote(),
      h('ul', { class: 'people' }, people.map((p) => personRow(p, active))),
      h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn', text: '＋ 新增家人朋友', onclick: () => { editing = {}; render(); window.scrollTo(0, 0); } })),
    );
  }

  function personRow(p, active) {
    // 每個人的卡片（#284）：「我」以外的人都有一張，講這個人對你是哪一種人
    const label = `${p.gender === '女' ? '她' : '他'}的卡片`;
    const cardBtn = p.self ? null : h('button', { type: 'button', class: 'link', 'aria-expanded': 'false', dataset: { cardLabel: label }, text: label });
    const li = h(
      'li',
      { class: p.id === active?.id ? 'active' : '' },
      h('div', { class: 'people-main' }, h('b', { text: p.name }), p.self ? h('span', { class: 'badge', text: '我' }) : null, p.relation ? h('span', { class: 'badge', text: relationLabel(p.relation, p.gender) }) : null, p.gender ? h('span', { class: 'badge alt', text: p.gender }) : null, p.birthOrder ? h('span', { class: 'badge', text: `多胞胎第 ${p.birthOrder}` }) : null,
        // 推測的時辰（時辰不確定工具採用的）：名單上也標出來，免得忘了不是真的出生時間
        p.hourGuess && !p.raw.knowTime ? h('span', { class: 'badge alt', text: `時辰推測：${HOUR_SLOTS.find((x) => x.id === p.hourGuess.slot).name}時` }) : null, h('div', { class: 'muted fine', text: `${p.fullName ? `本名 ${p.fullName}・` : ''}${(p.altNames || []).map((a) => `${a.kind} ${a.name}・`).join('')}${p.bloodType ? `${p.bloodType} 型・` : ''}${describeRaw(p.raw)}` })),
      h(
        'div',
        { class: 'people-actions' },
        cardBtn,
        p.id === active?.id ? h('span', { class: 'muted small', text: '查看中' }) : h('button', { type: 'button', class: 'link', text: '查看', onclick: () => ctx.setActive(p.id) }),
        h('button', { type: 'button', class: 'link', text: '編輯', onclick: () => { editing = { id: p.id }; render(); window.scrollTo(0, 0); } }),
        h('button', {
          type: 'button',
          class: 'link danger',
          text: '刪除',
          onclick: () => {
            if (window.confirm(`確定要從這支手機刪除「${p.name}」？`)) ctx.deletePerson(p.id);
          },
        }),
      ),
    );
    if (cardBtn) {
      cardBtn.addEventListener('click', () => (cardId === p.id ? closeCard(li, cardBtn) : openCard(li, p, cardBtn)));
      // 整頁重畫（存檔、切換查看的人）後，原本開著的卡片照樣開著
      if (cardId === p.id) openCard(li, p, cardBtn);
    }
    return li;
  }

  // ── 每個人的卡片：一次只開一張（50 人的名單全打開太長，也不用同時算好幾張）。
  // 在原地打開、收起，不整頁重畫：整頁重畫會把開著的編輯表單打到一半的字清掉
  let cardId = null;
  let cardMod = null;
  function shut() {
    root.querySelectorAll('.pcard').forEach((x) => x.remove());
    root.querySelectorAll('[data-card-label]').forEach((b) => { b.textContent = b.dataset.cardLabel; b.setAttribute('aria-expanded', 'false'); });
    cardId = null;
  }
  function closeCard(li, btn) {
    shut();
    // 卡片很長：收起後把這一列捲回眼前，焦點回到按鈕，不會停在名單底下不知道在哪
    li.scrollIntoView({ block: 'nearest' });
    btn.focus({ preventScroll: true });
  }
  function openCard(li, p, btn) {
    shut();
    cardId = p.id;
    btn.textContent = '收起卡片';
    btn.setAttribute('aria-expanded', 'true');
    const box = h('div', { class: 'pcard', role: 'region', 'aria-label': `${p.name}的卡片` });
    li.append(box);
    const draw = (m) => m.drawPersonCard(box, p, ctx, { onClose: () => closeCard(li, btn) });
    const fail = (err) => {
      const text = failureText(err, '卡片這次沒有算出來：收起再打開一次；一直不行，把 App 從多工畫面往上滑掉再打開。', { net: STALE_TEXT.fetch });
      if (text && box.isConnected) fill(box, h('p', { class: 'warn', text }));
    };
    (cardMod ? Promise.resolve().then(() => draw(cardMod)) : import('./person-card.js').then((m) => { cardMod = m; return draw(m); })).catch(fail);
  }

  // 準度紀錄（昨天過得順不順）：打開才載入。每次打開都重畫，剛匯入的備份、剛在運勢按的都看得到
  function renderLog() {
    const me = ctx.getPeople().find((p) => p.self);
    if (!me) return null;
    const box = h('div', {});
    const draw = () => import('./day-log-card.js').then((m) => m.logBody(box, { ctx, person: me, today: zoneToday(DEFAULT_TZ) })).catch((err) => {
      const text = failureText(err, '準度紀錄這次沒有打開：收起再打開一次；一直不行，把 App 從多工畫面往上滑掉再打開。', { net: STALE_TEXT.fetch });
      if (text) fill(box, h('p', { class: 'warn', text }));
    });
    return h('details', { class: 'more', ontoggle: (e) => { if (e.currentTarget.open) draw(); } }, h('summary', { id: 'me-log', text: '準度紀錄：App 說得準不準' }), box);
  }

  // ── 紀錄：查詢紀錄、準度紀錄放同一張卡
  function renderHistory() {
    const list = ctx.getHistory();
    const people = Object.fromEntries(ctx.getPeople().map((p) => [p.id, p.name]));
    const fmt = (iso) => {
      const d = new Date(iso);
      return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    };
    return h(
      'section',
      { class: 'card' },
      h(
        'details',
        { class: 'more first' },
        h('summary', { text: `查詢紀錄（${list.length}）` }),
        list.length
          ? h(
            'ul',
            { class: 'history' },
            list.slice(0, HISTORY_SHOWN).map((e) =>
              h(
                'li',
                {},
                h(
                  'details',
                  {},
                  h('summary', {}, h('span', { class: 'badge', text: HISTORY_LABEL[e.type] || e.type }), h('span', { text: ` ${e.title || ''}` }), h('span', { class: 'muted small', text: ` ${fmt(e.at)}${e.personId && people[e.personId] ? `・${people[e.personId]}` : ''}` })),
                  e.summary ? h('p', { text: e.summary }) : null,
                  h('button', { type: 'button', class: 'link danger', text: '刪除這筆', onclick: () => ctx.deleteHistory(e.id) }),
                ),
              ),
            ),
          )
          : h('div', { class: 'illo-row' }, illustration('records'), h('p', { class: 'hint', text: '還沒有紀錄。塔羅抽牌、配對結果，以及你在「命盤」「解惑」「樂透」按「存到紀錄」的內容，會保存在這裡。' })),
        // 最多存 300 筆但只列最近 50 筆（一次畫太多在舊手機會卡）；要講清楚，不然使用者以為舊紀錄不見了
        list.length > HISTORY_SHOWN ? h('p', { class: 'hint', text: `只列出最近 ${HISTORY_SHOWN} 筆；全部 ${list.length} 筆都在「匯出備份檔」裡。` }) : null,
        list.length
          ? h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn ghost', text: '清除全部紀錄', onclick: () => { if (window.confirm('確定清除全部查詢紀錄？')) ctx.clearHistory(); } }))
          : null,
      ),
      renderLog(),
    );
  }

  // ── 顯示與動畫：華麗動畫加多了，會暈或趕時間的人可以調低（不必去改整支手機的系統設定）
  function renderDisplay() {
    const { motion: level = 'full', openProcess } = ctx.getSettings();
    // 改設定會整頁重畫：這一段停在原位、鍵盤焦點留在剛按的那一格（以前選「輕量」，整頁跳回最上面）
    const change = (patch, sel) => {
      const at = (s) => root.querySelector(`#me-display ${s}`);
      inPlace([() => at('summary')], () => ctx.saveSettings(patch));
      at(sel)?.focus({ preventScroll: true });
    };
    return h(
      'section',
      { class: 'card' },
      h(
        'details',
        { class: 'more first', id: 'me-display', open: displayOpen, ontoggle: (e) => { displayOpen = e.currentTarget.open; } },
        h('summary', { text: '顯示與動畫' }),
        h('p', { class: 'field-label', text: '動畫強度' }),
        segmented({
          name: 'motion',
          label: '動畫強度',
          value: level,
          options: [{ value: 'full', label: '完整' }, { value: 'lite', label: '輕量' }, { value: 'off', label: '關閉' }],
          onChange: (v) => {
            change({ motion: v }, `[value="${v}"]`);
            ctx.toast(v === 'full' ? '已開啟完整動畫（含塔羅抽牌儀式）' : v === 'lite' ? '已改成輕量動畫：保留翻牌，拿掉儀式和特效' : '已關閉動畫：直接顯示結果');
          },
        }),
        h('p', { class: 'hint', text: '完整：塔羅會進入抽牌儀式、翻牌有星屑和反光。輕量：只留簡短的翻牌與淡入。關閉：所有動畫都直接顯示結果（手機設定「減少動態效果」打開時，也會自動關閉）。' }),
        h('p', { class: 'field-label', text: '推算過程' }),
        h('label', { class: 'check' },
          h('input', {
            type: 'checkbox',
            checked: openProcess,
            onchange: (e) => {
              const on = e.currentTarget.checked;
              change({ openProcess: on }, '.check input');
              ctx.toast(on ? '每一頁的推算過程會直接打開' : '推算過程收起來，要看再按');
            },
          }),
          h('span', { text: '每一頁的推算過程直接打開' })),
        h('p', { class: 'hint', text: '給想對照依據的人：命盤、分數怎麼來的、卦象不用每一頁都按一次「看推算過程」。老師的話一樣在最上面；哪一頁不想看，自己收起來就好。' }),
      ),
    );
  }

  // ── 備份與隱私
  function renderBackup() {
    const status = h('p', { class: 'hint', text: '檢查儲存狀態中…' });
    const storage = navigator.storage;
    if (storage && storage.persisted) {
      storage.persisted().then((p) => {
        status.textContent = p ? '這支手機已允許長期保存本 App 的資料。' : '瀏覽器在空間不足或久未使用時，可能清除網站資料。建議加入主畫面並定期匯出備份。';
      }).catch(() => { status.textContent = '無法確認儲存狀態；建議定期匯出備份。'; });
    } else {
      status.textContent = '建議加入主畫面並定期匯出備份。';
    }
    // 檔案選擇器藏起來、不進 Tab 順序，由可見的「匯入備份檔」按鈕觸發（避免 1×1 的隱形可聚焦目標）。
    // 不設 accept：iPhone 的「檔案」會把對不上的檔變灰色、選不到（被改成 .txt、沒有副檔名、從通訊軟體存下來的備份檔）；
    // 選錯檔由內容判斷，說清楚選到的是什麼、要改選哪個。
    const fileInput = h('input', { type: 'file', class: 'visually-hidden', tabindex: '-1', 'aria-label': '選擇備份檔或牌組 zip' });
    const importBox = h('div', { class: 'import-box', hidden: true });
    const deckNote = h('div', { hidden: true });
    fileInput.addEventListener('change', () => {
      const file = fileInput.files && fileInput.files[0];
      // 清掉才能再選同一個檔（不清的話選同一個檔不會觸發 change）；已經拿到的 file 照樣讀得到
      fileInput.value = '';
      if (file) withIo((io) => io.importFile(file, { ctx, box: importBox }));
    });
    return h(
      'section',
      { class: 'card' },
      h(
        'details',
        // 打開就先載入匯出匯入的程式：按「匯出備份檔」時要在點擊當下叫出 iPhone 的分享面板，等下載會被擋掉
        { class: 'more first', ontoggle: (e) => { if (e.currentTarget.open) withIo((io) => io.showDeckNote(deckNote, ctx), true); } },
        // 找功能的 id 放在標題，不放在 details：放在 details 會改掉裡面隱藏檔案選擇器的路徑，版面稽核的例外就對不上
        h('summary', { id: 'me-backup', text: '備份與隱私' }),
        h('p', { text: '名單、紀錄、設定都只存在這支手機，App 不會上傳。換手機或怕資料被清除時，請匯出備份檔自己保存。' }),
        status,
        h(
          'div',
          { class: 'actions' },
          h('button', { type: 'button', class: 'btn', text: '匯出備份檔', onclick: () => withIo((io) => io.exportBackup(ctx)) }),
          h('button', { type: 'button', class: 'btn', text: '匯入備份檔', onclick: () => fileInput.click() }),
          storage && storage.persist ? h('button', { type: 'button', class: 'btn ghost', text: '請瀏覽器長期保存', onclick: () => storage.persist().then((ok) => ctx.toast(ok ? '已允許長期保存' : '瀏覽器沒有同意，請加入主畫面並定期備份')).catch(() => ctx.toast('這個瀏覽器不支援')) }) : null,
        ),
        // 拿掉 accept 的代價：iPhone 會先跳「照片圖庫／拍照／選擇檔案」，備份檔在「選擇檔案」裡，先講好免得以為按錯
        h('p', { class: 'hint', text: '備份檔包含名單、紀錄、設定和各工具的選擇。iPhone 會先問從哪裡選，請點「選擇檔案」。匯入前會先列出檔案裡有什麼，選錯檔或檔案不完整會說明原因，不會動到手機上的資料。' }),
        deckNote,
        fileInput,
        importBox,
        h('div', { class: 'actions' }, h('button', {
          type: 'button',
          class: 'link danger',
          text: '清除這支手機上的全部資料',
          onclick: () => {
            if (window.confirm('名單、紀錄、設定、自訂牌圖都會刪除且無法復原（除非你有備份檔），確定？')) {
              ctx.wipeAll();
              ctx.toast('已清除');
            }
          },
        })),
      ),
    );
  }

  ctx.onProfile(render);
  ctx.onHistory(render);
  render();
}
