// 老師解盤的「三行結論」（#231）：斷語下面先列最重要的 3 點，其餘收進「看完整解讀」。
// 挑哪 3 點是純函式（pickTop），在這裡測；摺疊本身是畫面，E2E 測。離線可跑。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickTop } from '../js/ui/master.js';

const P = (claim, tone = 'info', more = {}) => ({ claim, tone, ...more });
const claims = (list) => list.map((p) => p.claim);

test('三點以內全部列出、順序不變；空的、沒有結論的不算', () => {
  assert.deepEqual(pickTop([]), []);
  assert.deepEqual(pickTop(undefined), []);
  assert.deepEqual(claims(pickTop([P('甲', 'bad'), null, P(''), P('乙', 'good')])), ['甲', '乙']);
  assert.deepEqual(claims(pickTop([P('甲'), P('乙', 'good'), P('丙', 'bad')])), ['甲', '乙', '丙']);
});

test('超過三點：第 1 點（總結）＋第一個要注意的＋第一個好的，照原本順序排', () => {
  const pts = [P('甲'), P('乙', 'good'), P('丙', 'good'), P('丁', 'bad'), P('戊', 'good')];
  assert.deepEqual(claims(pickTop(pts)), ['甲', '乙', '丁']);
  // 要注意的排在最前面也一樣照原本順序
  assert.deepEqual(claims(pickTop([P('甲', 'good'), P('乙', 'bad'), P('丙'), P('丁', 'good')])), ['甲', '乙', '丁']);
});

test('沒有要注意的點：挑第一個不是好話的（今日卡三好一提醒，三行不能全是好話）', () => {
  const today = [P('適合開會', 'good'), P('適合簽約', 'good'), P('貴人方位', 'good'), P('重要的事宜低調')];
  assert.deepEqual(claims(pickTop(today)), ['適合開會', '適合簽約', '重要的事宜低調']);
});

test('全部都是好話（或都沒標語氣）：照順序補滿', () => {
  assert.deepEqual(claims(pickTop(['一', '二', '三', '四', '五'].map((c) => P(c, 'good')))), ['一', '二', '三']);
  assert.deepEqual(claims(pickTop(['一', '二', '三', '四'].map((c) => ({ claim: c })))), ['一', '二', '三']);
});

test('產生器標了 top 就用標的，照原本順序；機械挑法挑不到的重點（例如財運的「最適合的賺錢方式」）靠這個', () => {
  const pts = [P('型', 'info', { top: true }), P('接得住', 'good'), P('守不住', 'bad', { top: true }), P('最適合', 'good', { top: true }), P('年份', 'good')];
  assert.deepEqual(claims(pickTop(pts)), ['型', '守不住', '最適合']);
  // 標超過三個只取前三個
  assert.deepEqual(claims(pickTop(pts.map((p) => ({ ...p, top: true })))), ['型', '接得住', '守不住']);
});

test('標的不到三點（例如只標了年份）：補第 1 點，剩一格先給要注意的，提醒不會被標記擠掉', () => {
  const pts = [P('甲'), P('乙', 'good'), P('丙', 'info', { top: true }), P('丁', 'bad'), P('戊', 'good')];
  assert.deepEqual(claims(pickTop(pts)), ['甲', '丙', '丁']);
});

test('沒有要注意的點時，剩下的位子先給好的，再給中性的（置產：「和房子有緣」比「居家運平穩」有用）', () => {
  const home = [P('沒有財庫'), P('居家運平穩'), P('和房子有緣', 'good'), P('適合買房：2026', 'good', { top: true })];
  assert.deepEqual(claims(pickTop(home)), ['沒有財庫', '和房子有緣', '適合買房：2026']);
});

test('max 可以調', () => {
  const pts = [P('甲'), P('乙', 'good'), P('丙', 'bad'), P('丁')];
  assert.deepEqual(claims(pickTop(pts, 2)), ['甲', '丙']);
  assert.deepEqual(claims(pickTop(pts, 4)), ['甲', '乙', '丙', '丁']);
});

// #287（2026-12-15）：斷語講總評、三行結論講細節。斷語已經講了的那一點（是哪一型、總評）標 inVerdict：
// 三行結論跳過它、改列下一點；完整解讀照樣列（masterCard 的完整解讀用的是全部的點，不經過 pickTop）
test('斷語講過的點（inVerdict）不進三行結論，由後面的點補上；全部都講過就沒有三行', () => {
  // 跳過之後照原本的挑法：剩下的第 1 點（乙）＋第一個要注意的（丙）＋第一個還沒挑的好話（戊）
  const pts = [P('主命數 5「自由型」', 'info', { inVerdict: true }), P('乙', 'good'), P('丙', 'bad'), P('丁'), P('戊', 'good')];
  assert.deepEqual(claims(pickTop(pts)), ['乙', '丙', '戊']);
  // 三點以內：照樣跳過，不硬補
  assert.deepEqual(claims(pickTop([P('甲', 'good', { inVerdict: true }), P('乙'), P('丙', 'bad')])), ['乙', '丙']);
  // top 標記也蓋不過 inVerdict
  assert.deepEqual(claims(pickTop([P('甲', 'info', { inVerdict: true, top: true }), P('乙'), P('丙'), P('丁'), P('戊')])), ['乙', '丙', '丁']);
  assert.deepEqual(pickTop([P('甲', 'info', { inVerdict: true }), P('乙', 'good', { inVerdict: true })]), []);
  // inVerdict 是 false 或沒寫：照舊
  assert.deepEqual(claims(pickTop([P('甲', 'info', { inVerdict: false }), P('乙')])), ['甲', '乙']);
});
