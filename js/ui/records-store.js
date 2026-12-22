// 名單、紀錄、設定的讀寫（localStorage，只在這支手機）。資料規則在 js/core/records.js。
// 舊版只存一份「profile」，第一次開新版時自動搬進名單，當作「我」。

import { load, save, remove, removeAll } from './storage.js';
import {
  sanitizePerson, sanitizeHistory, sanitizeSettings, addHistory, newId, LIMITS,
} from '../core/records.js';

// 一筆一筆讀：以前一筆丟錯、或存的不是清單，整個 App 就打不開，連備份都匯不出來
const rows = (key) => [load(key)].flat().filter((x) => x && typeof x === 'object');
const read = (fix, x) => {
  try {
    return fix(x);
  } catch {
    return null;
  }
};

// 讀不出來的人：名單上寫是誰，存檔時原樣留著（以後的版本讀得出來就自己回來），不能默默不見
let unread = [];
export const unreadNames = () => unread.map((x) => (typeof x.name === 'string' && x.name.slice(0, LIMITS.name)) || '沒有名字');

export function loadAll() {
  unread = [];
  let people = rows('people').flatMap((x) => {
    const p = read(sanitizePerson, x);
    if (!p && (x.name || x.raw)) unread.push(x);
    return p || [];
  });
  const history = rows('history').map((x) => read(sanitizeHistory, x)).filter(Boolean);
  const settings = sanitizeSettings(load('settings'));
  const legacy = load('profile');
  if (legacy && people.length === 0) {
    const me = read(sanitizePerson, { id: newId('p'), name: '我', self: true, raw: { ...legacy, calendar: 'solar' } });
    if (me) {
      people = [me];
      settings.activeId = me.id;
      save('people', people);
      save('settings', settings);
    }
    remove('profile');
  }
  if (!people.some((p) => p.id === settings.activeId)) settings.activeId = people[0]?.id || null;
  return { people, history, settings };
}

/** 寫入；回傳 false 代表儲存空間不足或被瀏覽器擋下 */
export function persist(state) {
  unread = unread.filter((x) => !state.people.some((p) => p.id === x.id)); // 從備份匯回來的那個人不用再留
  const ok1 = save('people', [...state.people, ...unread]);
  const ok2 = save('history', state.history);
  const ok3 = save('settings', state.settings);
  return ok1 && ok2 && ok3;
}

export function upsertPerson(state, person) {
  const clean = sanitizePerson(person);
  if (!clean) return { ok: false, error: '資料不完整，沒有存成功' };
  const exists = state.people.some((p) => p.id === clean.id);
  if (!exists && state.people.length >= LIMITS.people) return { ok: false, error: `名單最多 ${LIMITS.people} 人` };
  const people = exists ? state.people.map((p) => (p.id === clean.id ? clean : p)) : [...state.people, clean];
  return { ok: true, state: { ...state, people }, person: clean };
}

export function deletePerson(state, id) {
  const people = state.people.filter((p) => p.id !== id);
  const settings = { ...state.settings, activeId: state.settings.activeId === id ? people[0]?.id || null : state.settings.activeId };
  const history = state.history.map((h) => (h.personId === id ? { ...h, personId: null } : h));
  return { ...state, people, settings, history };
}

export function appendHistory(state, entry) {
  return { ...state, history: addHistory(state.history, { id: newId('h'), ...entry }) };
}

export function dropUnread() {
  unread = [];
}

export function wipeAll() {
  removeAll();
  unread = [];
  return { people: [], history: [], settings: sanitizeSettings(null) };
}
