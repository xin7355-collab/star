// 時運的四運名稱照年紀換（age.js 的 lifeAt）：孩子的愛情看人緣、事業看學業，長輩的愛情叫感情、事業看辦事。
// 和 master-texts.js periodMaster 的講法同一套（2026-12-18 第十一輪：老師卡寫「學業運只有 35 分」，
// 推算過程的分數條還寫「事業 35」就對不起來）。分數不變，只換名稱；上班年紀照原本的「愛情」「事業」。
// 獨立成小檔：fortune.js 首次開啟就預載（index.html 的 modulepreload），照年紀的字只有時運頁用得到，放這裡等用到才載。
import { AREAS, summarize } from './fortune.js';

const AREA_LABEL_LIFE = { young: { love: '人緣', career: '學業' }, old: { love: '感情', career: '辦事' } };

/** 照年紀的四運（id、label）；不是孩子、長輩就是原本的 AREAS */
export function areasFor(life = 'work') {
  const L = AREA_LABEL_LIFE[life];
  return L ? AREAS.map((a) => (L[a.id] ? { ...a, label: L[a.id] } : a)) : AREAS;
}

/** computeFortune 的 summary 照年紀換四運的名稱（看孩子、長輩自己的星座時用；大人照原本那句） */
export function summaryFor(f, life = 'work') {
  return AREA_LABEL_LIFE[life] ? summarize(f.signIndex, f.scores, f.best, f.worst, f.period, areasFor(life)) : f.summary;
}
