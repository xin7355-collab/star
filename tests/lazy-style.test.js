// 用到才載入的樣式表（js/ui/lazy-style.js）：載好才打開儀式、同一份只抓一次、載不到要說得出是網路問題、
// 失敗的不記住（網路恢復後再按一次會重新抓）。用假的 document 測，不用開瀏覽器。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { loadStyle } from '../js/ui/lazy-style.js';
import { staleKind } from '../js/ui/stale-module.js';

/** 假的 document：記下放進 <head> 的 <link>，測試自己決定什麼時候觸發 load、error */
function fakeDoc() {
  const head = [];
  const doc = {
    head: {
      append(el) {
        head.push(el);
        el.parent = head;
      },
    },
    createElement(tag) {
      const listeners = {};
      return {
        tag,
        addEventListener(type, fn) { listeners[type] = fn; },
        fire(type) { if (listeners[type]) listeners[type](); },
        remove() { const i = head.indexOf(this); if (i >= 0) head.splice(i, 1); },
      };
    },
  };
  return { doc, head };
}
const settle = () => new Promise((r) => setImmediate(r));

test('放一個 <link rel=stylesheet> 進 <head>，載好才算完成；同一個網址只抓一次', async () => {
  const { doc, head } = fakeDoc();
  const url = 'https://example.invalid/star/v/1/css/a.css';
  let done = false;
  const job = loadStyle(url, { doc }).then(() => { done = true; });
  assert.equal(head.length, 1);
  assert.deepEqual([head[0].tag, head[0].rel, head[0].href], ['link', 'stylesheet', url]);
  await settle();
  assert.equal(done, false, '還沒載好不能先打開（沒有樣式的全畫面會整頁亂掉）');
  head[0].fire('load');
  await job;
  assert.equal(done, true);
  await loadStyle(new URL(url), { doc }); // 第二次（URL 物件也一樣）：直接好，不再放一個 <link>
  assert.equal(head.length, 1);
});

test('載不到：拿掉那個 <link>、訊息讓 stale-module 認得是「檔案下載不到」；網路恢復後再按一次會重新抓', async () => {
  const { doc, head } = fakeDoc();
  const url = 'https://example.invalid/star/v/1/css/b.css';
  const first = loadStyle(url, { doc });
  head[0].fire('error');
  const err = await first.then(() => null, (e) => e);
  assert.ok(err, '載不到要 reject，呼叫的地方才會改用直接擲');
  assert.equal(staleKind(err), 'fetch', `訊息「${err.message}」要被認成下載不到（不是新舊版混用，不能自動重載）`);
  assert.match(err.message, /b\.css/);
  assert.equal(head.length, 0, '失敗的 <link> 要拿掉');
  const again = loadStyle(url, { doc });
  assert.equal(head.length, 1, '失敗的不記住：再呼叫一次會重新放一個 <link>');
  head[0].fire('load');
  await again;
});

test('太久沒有回應（例如網路卡住）也當成下載不到，不會讓按鈕一直沒反應', async () => {
  const { doc, head } = fakeDoc();
  const err = await loadStyle('https://example.invalid/star/v/1/css/c.css', { doc, timeout: 20 }).then(() => null, (e) => e);
  assert.ok(err);
  assert.equal(staleKind(err), 'fetch');
  assert.match(err.message, /太久沒有回應/);
  assert.equal(head.length, 0);
});

// 用到才載入的樣式一載進來就管到全 App：裡面的類別和 app.css 同名，主畫面會跟著變樣——運勢的等級「偏守」叫 .verdict，
// 解惑也有一個（畫成 92px 的圓圈），起過一次卦再回運勢，等級就變成圓圈
test('用到才載入的樣式表，類別名稱不能和 app.css 重複', () => {
  const heads = (file) => {
    const css = readFileSync(new URL(`../css/${file}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const out = new Set();
    for (const rule of css.matchAll(/(?:^|[{}])\s*([^{}@]+)\{/g)) {
      for (const sel of rule[1].split(',')) {
        const first = sel.trim().match(/^\.([\w-]+)/);
        if (first) out.add(first[1]);
      }
    }
    return out;
  };
  const main = heads('app.css');
  const lazy = readdirSync(new URL('../css/', import.meta.url)).filter((f) => f.endsWith('.css') && !['app.css', 'tokens.css'].includes(f));
  assert.ok(main.has('verdict') && lazy.includes('jiehuo.css'), '量得到主樣式和用到才載入的樣式');
  for (const file of lazy) assert.deepEqual([...heads(file)].filter((c) => main.has(c)), [], `${file} 和 app.css 同名的類別`);
});
