// scripts/load-time.mjs（量第一次打開的時間）只准量本機伺服器：這支會開瀏覽器去打網址，不能被拿去打任意網站。離線可跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { localUrl } from '../scripts/load-time.mjs';

test('只收本機的 http(s) 網址；外部網站、其他協定、壞掉的網址都不收', () => {
  assert.equal(localUrl('http://127.0.0.1:4182/'), 'http://127.0.0.1:4182/');
  assert.equal(localUrl('http://localhost:4173/?t=1'), 'http://localhost:4173/?t=1');
  for (const bad of ['https://example.com/', 'http://127.0.0.1.example.com/', 'file:///etc/passwd', 'javascript:alert(1)', 'ftp://127.0.0.1/', '127.0.0.1:4182', '']) {
    assert.equal(localUrl(bad), null, bad);
  }
});
