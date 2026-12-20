// 時家奇門（工作包 10）：104 張盤逐宮和外部排盤對照（涵蓋 24 節氣 × 上中下元全部 72 種局、旬首在九個宮、
// 值使落在九個宮、八種轉動、夜子時、節氣交接前後 3 分鐘）；定局換節氣看交接時刻、元看符頭；中五宮寄坤；
// 八門八神照八宮轉；夜子時跟「子時換日」設定；年命落宮；一宮順不順的讀法；伏吟反吟；輸入不對要丟錯。
// 對照表是外部排盤 kinqimen 0.4.0 算出來的結果（只取結果、不抄程式），同一批時刻 3meta 2.6.0 的定局也一致；
// 三個外部套件、兩萬多個時刻的比對方法和差異寫在 docs/DECISIONS.md（2026-12-07）。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Solar } from '../vendor/lunar.js';
import { qimenChart, yearLife, palaceReading, goodDirections, chartNotes, ganzhiIndex, TERMS, RING, STAR_HOME, DOOR_HOME, GODS } from '../js/core/qimen.js';
import { PALACE, STAR, DOOR, GOD, STEM, TONE_WORD, QIMEN_HELP, QIMEN_SCHOOLS } from '../js/core/qimen-texts.js';

// 外部排盤的結果：時刻（台灣時間）、節氣陰陽遁局數元、地盤干（1 2 3 4 6 7 8 9 宮，最後一個是中五宮）、
// 天盤干、九星、八門、八神（都照 1 2 3 4 6 7 8 9 宮）、時柱的旬空兩支＋驛馬。天芮那一宮也帶著天禽（寄坤）
const GOLDEN = [
  '2025-01-01 00:30 冬至陽7中 辛壬癸丁乙戊己庚丙 庚己戊乙丁癸壬辛 英任柱心輔沖芮蓬 生驚杜景休開傷死 合符玄地陰蛇虎天 申酉寅',
  '2025-01-01 07:30 冬至陽7中 辛壬癸丁乙戊己庚丙 壬癸乙辛庚丁戊己 芮沖心蓬英輔柱任 景生驚開杜傷死休 虎蛇地天合陰玄符 申酉寅',
  '2025-01-01 14:30 冬至陽7中 辛壬癸丁乙戊己庚丙 乙庚己癸戊壬辛丁 心英任沖柱芮蓬輔 休死傷杜開驚生景 地合符蛇玄虎天陰 申酉巳',
  '2025-01-01 21:30 冬至陽7中 辛壬癸丁乙戊己庚丙 己戊丁庚辛乙癸壬 任柱輔英蓬心沖芮 傷開景死生休杜驚 玄陰天符虎合地蛇 午未巳',
  '2025-01-02 04:30 冬至陽7中 辛壬癸丁乙戊己庚丙 辛壬癸丁乙戊己庚 蓬芮沖輔心柱任英 死傷開休景杜驚生 虎蛇地天合陰玄符 午未申',
  '2025-01-02 11:30 冬至陽7中 辛壬癸丁乙戊己庚丙 辛壬癸丁乙戊己庚 蓬芮沖輔心柱任英 休死傷杜開驚生景 符玄陰合天地蛇虎 辰巳申',
  '2025-01-02 18:30 冬至陽7中 辛壬癸丁乙戊己庚丙 壬癸乙辛庚丁戊己 芮沖心蓬英輔柱任 死傷開休景杜驚生 玄陰天符虎合地蛇 辰巳亥',
  '2025-01-03 08:30 冬至陽7中 辛壬癸丁乙戊己庚丙 辛壬癸丁乙戊己庚 蓬芮沖輔心柱任英 休死傷杜開驚生景 合符玄地陰蛇虎天 寅卯寅',
  '2025-01-03 22:30 冬至陽7中 辛壬癸丁乙戊己庚丙 壬癸乙辛庚丁戊己 芮沖心蓬英輔柱任 生驚杜景休開傷死 符玄陰合天地蛇虎 寅卯巳',
  '2025-01-04 05:30 冬至陽7中 辛壬癸丁乙戊己庚丙 丁辛壬戊癸己庚乙 輔蓬芮柱沖任英心 開景生傷驚死休杜 蛇地合虎符天陰玄 子丑巳',
  '2025-01-04 12:30 冬至陽7中 辛壬癸丁乙戊己庚丙 庚己戊乙丁癸壬辛 英任柱心輔沖芮蓬 景生驚開杜傷死休 陰天虎玄蛇符合地 子丑申',
  '2025-01-05 02:30 冬至陽4下 丁丙乙戊庚辛壬癸己 壬辛戊癸丁庚乙丙 任柱輔英蓬心沖芮 驚杜休生死景開傷 地合符蛇玄虎天陰 戌亥亥',
  '2025-01-05 09:30 冬至陽4下 丁丙乙戊庚辛壬癸己 辛戊丁壬丙癸庚乙 柱輔蓬任芮英心沖 開景生傷驚死休杜 合符玄地陰蛇虎天 戌亥亥',
  '2025-01-05 16:30 小寒陽5下 癸丁丙乙己庚辛壬戊 辛庚乙壬癸己丙丁 任柱輔英蓬心沖芮 傷開景死生休杜驚 虎蛇地天合陰玄符 戌亥寅',
  '2025-01-05 23:30 小寒陽5下 癸丁丙乙己庚辛壬戊 丁丙己癸壬乙庚辛 芮沖心蓬英輔柱任 驚杜休生死景開傷 地合符蛇玄虎天陰 申酉寅',
  '2025-01-06 20:30 小寒陽5下 癸丁丙乙己庚辛壬戊 壬辛庚己乙丙丁癸 英任柱心輔沖芮蓬 傷開景死生休杜驚 地合符蛇玄虎天陰 午未申',
  '2025-01-10 01:30 小寒陽2上 乙戊己庚壬癸丁丙辛 戊己壬乙丙庚癸丁 芮沖心蓬英輔柱任 杜休死驚傷生景開 符玄陰合天地蛇虎 戌亥亥',
  '2025-01-10 22:30 小寒陽2上 乙戊己庚壬癸丁丙辛 己壬丙戊丁乙庚癸 沖心英芮任蓬輔柱 開景生傷驚死休杜 符玄陰合天地蛇虎 申酉巳',
  '2025-01-15 00:30 小寒陽8中 庚辛壬癸丙乙戊己丁 庚辛壬癸丙乙戊己 蓬芮沖輔心柱任英 休死傷杜開驚生景 天虎蛇陰地玄符合 戌亥寅',
  '2025-01-20 06:30 大寒陽6下 壬癸丁丙戊己庚辛乙 癸丁戊壬辛丙己庚 芮沖心蓬英輔柱任 杜休死驚傷生景開 地合符蛇玄虎天陰 戌亥巳',
  '2025-01-25 05:30 大寒陽3上 丙乙戊己辛壬癸丁庚 壬己丙癸乙丁辛戊 柱輔蓬任芮英心沖 杜休死驚傷生景開 虎蛇地天合陰玄符 戌亥巳',
  '2025-01-30 04:30 大寒陽9中 己庚辛壬丁丙乙戊癸 丙壬己乙庚戊丁辛 柱輔蓬任芮英心沖 開景生傷驚死休杜 陰天虎玄蛇符合地 戌亥申',
  '2025-02-04 03:30 立春陽2下 乙戊己庚壬癸丁丙辛 丁癸庚丙乙壬己戊 任柱輔英蓬心沖芮 傷開景死生休杜驚 虎蛇地天合陰玄符 戌亥申',
  '2025-02-09 02:30 立春陽8上 庚辛壬癸丙乙戊己丁 癸庚辛乙壬戊己丙 輔蓬芮柱沖任英心 死傷開休景杜驚生 陰天虎玄蛇符合地 戌亥亥',
  '2025-02-14 01:30 立春陽5中 癸丁丙乙己庚辛壬戊 丙己壬丁辛癸乙庚 沖心英芮任蓬輔柱 驚杜休生死景開傷 玄陰天符虎合地蛇 戌亥亥',
  '2025-02-19 00:30 雨水陽3下 丙乙戊己辛壬癸丁庚 丙乙戊己辛壬癸丁 蓬芮沖輔心柱任英 休死傷杜開驚生景 地合符蛇玄虎天陰 戌亥寅',
  '2025-02-23 23:30 雨水陽9上 己庚辛壬丁丙乙戊癸 己庚辛壬丁丙乙戊 蓬芮沖輔心柱任英 休死傷杜開驚生景 虎蛇地天合陰玄符 戌亥寅',
  '2025-03-01 05:30 雨水陽6中 壬癸丁丙戊己庚辛乙 癸丁戊壬辛丙己庚 芮沖心蓬英輔柱任 杜休死驚傷生景開 地合符蛇玄虎天陰 戌亥巳',
  '2025-03-05 21:30 驚蟄陽7中 辛壬癸丁乙戊己庚丙 辛壬癸丁乙戊己庚 蓬芮沖輔心柱任英 休死傷杜開驚生景 地合符蛇玄虎天陰 子丑巳',
  '2025-03-06 04:30 驚蟄陽4下 丁丙乙戊庚辛壬癸己 辛戊丁壬丙癸庚乙 柱輔蓬任芮英心沖 景生驚開杜傷死休 合符玄地陰蛇虎天 戌亥申',
  '2025-03-11 03:30 驚蟄陽1上 戊己庚辛癸丁丙乙壬 癸乙丙庚丁己戊辛 心英任沖柱芮蓬輔 驚杜休生死景開傷 天虎蛇陰地玄符合 戌亥申',
  '2025-03-20 18:30 春分陽9中 己庚辛壬丁丙乙戊癸 壬己庚丙辛乙戊丁 輔蓬芮柱沖任英心 杜休死驚傷生景開 地合符蛇玄虎天陰 子丑亥',
  '2025-03-21 01:30 春分陽6下 壬癸丁丙戊己庚辛乙 丁戊辛癸庚壬丙己 沖心英芮任蓬輔柱 生驚杜景休開傷死 合符玄地陰蛇虎天 戌亥亥',
  '2025-03-26 00:30 春分陽3上 丙乙戊己辛壬癸丁庚 丙乙戊己辛壬癸丁 蓬芮沖輔心柱任英 休死傷杜開驚生景 地合符蛇玄虎天陰 戌亥寅',
  '2025-04-04 22:30 清明陽1中 戊己庚辛癸丁丙乙壬 戊己庚辛癸丁丙乙 蓬芮沖輔心柱任英 休死傷杜開驚生景 蛇地合虎符天陰玄 子丑巳',
  '2025-04-05 05:30 清明陽7下 辛壬癸丁乙戊己庚丙 丁辛壬戊癸己庚乙 輔蓬芮柱沖任英心 驚杜休生死景開傷 玄陰天符虎合地蛇 戌亥巳',
  '2025-04-10 04:30 清明陽4上 丁丙乙戊庚辛壬癸己 辛戊丁壬丙癸庚乙 柱輔蓬任芮英心沖 景生驚開杜傷死休 合符玄地陰蛇虎天 戌亥申',
  '2025-04-20 09:30 穀雨陽8下 庚辛壬癸丙乙戊己丁 辛壬丙庚己癸乙戊 芮沖心蓬英輔柱任 驚杜休生死景開傷 虎蛇地天合陰玄符 戌亥亥',
  '2025-04-25 01:30 穀雨陽5上 癸丁丙乙己庚辛壬戊 丙己壬丁辛癸乙庚 沖心英芮任蓬輔柱 驚杜休生死景開傷 玄陰天符虎合地蛇 戌亥亥',
  '2025-04-30 00:30 穀雨陽2中 乙戊己庚壬癸丁丙辛 乙戊己庚壬癸丁丙 蓬芮沖輔心柱任英 休死傷杜開驚生景 合符玄地陰蛇虎天 戌亥寅',
  '2025-05-05 20:30 立夏陽7下 辛壬癸丁乙戊己庚丙 辛壬癸丁乙戊己庚 蓬芮沖輔心柱任英 休死傷杜開驚生景 天虎蛇陰地玄符合 申酉申',
  '2025-05-10 05:30 立夏陽4上 丁丙乙戊庚辛壬癸己 戊丁丙辛乙壬癸庚 輔蓬芮柱沖任英心 死傷開休景杜驚生 符玄陰合天地蛇虎 戌亥巳',
  '2025-05-15 04:30 立夏陽1中 戊己庚辛癸丁丙乙壬 癸乙丙庚丁己戊辛 心英任沖柱芮蓬輔 驚杜休生死景開傷 天虎蛇陰地玄符合 戌亥申',
  '2025-05-21 07:30 小滿陽8下 庚辛壬癸丙乙戊己丁 己戊乙丙癸壬辛庚 英任柱心輔沖芮蓬 死傷開休景杜驚生 符玄陰合天地蛇虎 申酉寅',
  '2025-05-25 02:30 小滿陽5上 癸丁丙乙己庚辛壬戊 丙己壬丁辛癸乙庚 沖心英芮任蓬輔柱 驚杜休生死景開傷 玄陰天符虎合地蛇 戌亥亥',
  '2025-05-30 01:30 小滿陽2中 乙戊己庚壬癸丁丙辛 戊己壬乙丙庚癸丁 芮沖心蓬英輔柱任 杜休死驚傷生景開 符玄陰合天地蛇虎 戌亥亥',
  '2025-06-05 18:30 芒種陽9下 己庚辛壬丁丙乙戊癸 戊乙丙丁壬辛庚己 英任柱心輔沖芮蓬 杜休死驚傷生景開 天虎蛇陰地玄符合 午未亥',
  '2025-06-08 23:30 芒種陽6上 壬癸丁丙戊己庚辛乙 壬癸丁丙戊己庚辛 蓬芮沖輔心柱任英 休死傷杜開驚生景 蛇地合虎符天陰玄 戌亥寅',
  '2025-06-14 05:30 芒種陽3中 丙乙戊己辛壬癸丁庚 壬己丙癸乙丁辛戊 柱輔蓬任芮英心沖 杜休死驚傷生景開 虎蛇地天合陰玄符 戌亥巳',
  '2025-06-21 12:30 夏至陰6下 癸壬辛庚戊乙丙丁己 癸壬辛庚戊乙丙丁 蓬芮沖輔心柱任英 休死傷杜開驚生景 陰玄符天合虎蛇地 辰巳申',
  '2025-06-21 19:30 夏至陰6下 癸壬辛庚戊乙丙丁己 庚癸壬乙辛丙丁戊 輔蓬芮柱沖任英心 生驚杜景休開傷死 天陰玄虎符蛇地合 辰巳申',
  '2025-06-22 02:30 夏至陰6下 癸壬辛庚戊乙丙丁己 癸壬辛庚戊乙丙丁 蓬芮沖輔心柱任英 死傷開休景杜驚生 陰玄符天合虎蛇地 辰巳亥',
  '2025-06-22 09:30 夏至陰6下 癸壬辛庚戊乙丙丁己 戊丁丙辛乙壬癸庚 心英任沖柱芮蓬輔 死傷開休景杜驚生 地蛇虎合天符玄陰 寅卯亥',
  '2025-06-22 16:30 夏至陰6下 癸壬辛庚戊乙丙丁己 乙庚癸丙壬丁戊辛 柱輔蓬任芮英心沖 開景生傷驚死休杜 天陰玄虎符蛇地合 寅卯寅',
  '2025-06-22 23:30 夏至陰6下 癸壬辛庚戊乙丙丁己 癸壬辛庚戊乙丙丁 蓬芮沖輔心柱任英 杜休死驚傷生景開 玄符合陰地天虎蛇 寅卯寅',
  '2025-06-23 06:30 夏至陰6下 癸壬辛庚戊乙丙丁己 辛戊丁壬丙癸庚乙 沖心英芮任蓬輔柱 景生驚開杜傷死休 地蛇虎合天符玄陰 子丑巳',
  '2025-06-23 20:30 夏至陰6下 癸壬辛庚戊乙丙丁己 庚癸壬乙辛丙丁戊 輔蓬芮柱沖任英心 杜休死驚傷生景開 玄符合陰地天虎蛇 子丑申',
  '2025-06-24 03:30 夏至陰9上 乙丙丁癸辛庚己戊壬 辛戊己丁庚丙乙癸 心英任沖柱芮蓬輔 驚杜休生死景開傷 玄符合陰地天虎蛇 戌亥申',
  '2025-06-24 10:30 夏至陰9上 乙丙丁癸辛庚己戊壬 癸乙丙庚丁己戊辛 輔蓬芮柱沖任英心 生驚杜景休開傷死 蛇虎天地陰合符玄 戌亥亥',
  '2025-06-25 00:30 夏至陰9上 乙丙丁癸辛庚己戊壬 戊己庚辛癸丁丙乙 英任柱心輔沖芮蓬 傷開景死生休杜驚 玄符合陰地天虎蛇 申酉寅',
  '2025-06-25 21:30 夏至陰9上 乙丙丁癸辛庚己戊壬 戊己庚辛癸丁丙乙 英任柱心輔沖芮蓬 杜休死驚傷生景開 陰玄符天合虎蛇地 午未巳',
  '2025-06-26 11:30 夏至陰9上 乙丙丁癸辛庚己戊壬 乙丙丁癸辛庚己戊 蓬芮沖輔心柱任英 休死傷杜開驚生景 天陰玄虎符蛇地合 辰巳申',
  '2025-06-27 08:30 夏至陰9上 乙丙丁癸辛庚己戊壬 乙丙丁癸辛庚己戊 蓬芮沖輔心柱任英 休死傷杜開驚生景 玄符合陰地天虎蛇 寅卯寅',
  '2025-06-28 05:30 夏至陰9上 乙丙丁癸辛庚己戊壬 癸乙丙庚丁己戊辛 輔蓬芮柱沖任英心 生驚杜景休開傷死 符合地玄蛇陰天虎 子丑巳',
  '2025-06-29 02:30 夏至陰3中 庚己戊乙丁癸壬辛丙 丁辛壬戊癸己庚乙 心英任沖柱芮蓬輔 死傷開休景杜驚生 合地蛇符虎玄陰天 戌亥亥',
  '2025-07-07 06:30 小暑陰5下 壬辛庚己乙丙丁癸戊 丁丙己癸壬乙庚辛 任柱輔英蓬心沖芮 休死傷杜開驚生景 虎天陰蛇玄地合符 辰巳巳',
  '2025-07-09 00:30 小暑陰8上 丙丁癸壬庚己戊乙辛 丙丁癸壬庚己戊乙 蓬芮沖輔心柱任英 休死傷杜開驚生景 蛇虎天地陰合符玄 戌亥寅',
  '2025-07-13 23:30 小暑陰2中 己戊乙丙癸壬辛庚丁 己戊乙丙癸壬辛庚 蓬芮沖輔心柱任英 休死傷杜開驚生景 玄符合陰地天虎蛇 戌亥寅',
  '2025-07-23 00:30 大暑陰4下 辛庚己戊丙丁癸壬乙 辛庚己戊丙丁癸壬 蓬芮沖輔心柱任英 景生驚開杜傷死休 虎天陰蛇玄地合符 寅卯寅',
  '2025-07-24 04:30 大暑陰7上 丁癸壬辛己戊乙丙庚 壬己丙癸乙丁辛戊 沖心英芮任蓬輔柱 生驚杜景休開傷死 虎天陰蛇玄地合符 戌亥申',
  '2025-07-29 03:30 大暑陰1中 戊乙丙丁壬辛庚己癸 辛丁戊庚乙己壬丙 柱輔蓬任芮英心沖 開景生傷驚死休杜 陰玄符天合虎蛇地 戌亥申',
  '2025-08-07 18:30 立秋陰8下 丙丁癸壬庚己戊乙辛 丁癸庚丙乙壬己戊 芮沖心蓬英輔柱任 死傷開休景杜驚生 玄符合陰地天虎蛇 子丑亥',
  '2025-08-08 01:30 立秋陰2上 己戊乙丙癸壬辛庚丁 丙己戊壬乙辛庚癸 輔蓬芮柱沖任英心 死傷開休景杜驚生 陰玄符天合虎蛇地 戌亥亥',
  '2025-08-13 00:30 立秋陰5中 壬辛庚己乙丙丁癸戊 壬辛庚己乙丙丁癸 蓬芮沖輔心柱任英 休死傷杜開驚生景 玄符合陰地天虎蛇 戌亥寅',
  '2025-08-23 05:30 處暑陰1上 戊乙丙丁壬辛庚己癸 乙丙壬戊己丁辛庚 芮沖心蓬英輔柱任 傷開景死生休杜驚 合地蛇符虎玄陰天 戌亥巳',
  '2025-08-28 04:30 處暑陰4中 辛庚己戊丙丁癸壬乙 壬癸丁丙戊己庚辛 英任柱心輔沖芮蓬 驚杜休生死景開傷 天陰玄虎符蛇地合 戌亥申',
  '2025-09-02 03:30 處暑陰7下 丁癸壬辛己戊乙丙庚 壬己丙癸乙丁辛戊 沖心英芮任蓬輔柱 生驚杜景休開傷死 虎天陰蛇玄地合符 戌亥申',
  '2025-09-07 23:30 白露陰9上 乙丙丁癸辛庚己戊壬 戊己庚辛癸丁丙乙 英任柱心輔沖芮蓬 傷開景死生休杜驚 玄符合陰地天虎蛇 申酉寅',
  '2025-09-12 01:30 白露陰3中 庚己戊乙丁癸壬辛丙 丁辛壬戊癸己庚乙 心英任沖柱芮蓬輔 死傷開休景杜驚生 合地蛇符虎玄陰天 戌亥亥',
  '2025-09-17 00:30 白露陰6下 癸壬辛庚戊乙丙丁己 癸壬辛庚戊乙丙丁 蓬芮沖輔心柱任英 休死傷杜開驚生景 天陰玄虎符蛇地合 戌亥寅',
  '2025-09-23 03:30 秋分陰7上 丁癸壬辛己戊乙丙庚 乙戊辛丙丁己壬癸 任柱輔英蓬心沖芮 傷開景死生休杜驚 地蛇虎合天符玄陰 申酉申',
  '2025-09-27 05:30 秋分陰1中 戊乙丙丁壬辛庚己癸 乙丙壬戊己丁辛庚 芮沖心蓬英輔柱任 傷開景死生休杜驚 合地蛇符虎玄陰天 戌亥巳',
  '2025-10-02 04:30 秋分陰4下 辛庚己戊丙丁癸壬乙 壬癸丁丙戊己庚辛 英任柱心輔沖芮蓬 驚杜休生死景開傷 天陰玄虎符蛇地合 戌亥申',
  '2025-10-08 14:30 寒露陰6上 癸壬辛庚戊乙丙丁己 壬辛戊癸丁庚乙丙 芮沖心蓬英輔柱任 休死傷杜開驚生景 符合地玄蛇陰天虎 申酉巳',
  '2025-10-12 02:30 寒露陰9中 乙丙丁癸辛庚己戊壬 戊己庚辛癸丁丙乙 英任柱心輔沖芮蓬 杜休死驚傷生景開 符合地玄蛇陰天虎 戌亥亥',
  '2025-10-17 01:30 寒露陰3下 庚己戊乙丁癸壬辛丙 丁辛壬戊癸己庚乙 心英任沖柱芮蓬輔 死傷開休景杜驚生 合地蛇符虎玄陰天 戌亥亥',
  '2025-10-23 18:30 霜降陰5上 壬辛庚己乙丙丁癸戊 己壬辛丙庚丁癸乙 輔蓬芮柱沖任英心 死傷開休景杜驚生 天陰玄虎符蛇地合 午未亥',
  '2025-10-26 23:30 霜降陰8中 丙丁癸壬庚己戊乙辛 丙丁癸壬庚己戊乙 蓬芮沖輔心柱任英 休死傷杜開驚生景 蛇虎天地陰合符玄 戌亥寅',
  '2025-11-01 05:30 霜降陰2下 己戊乙丙癸壬辛庚丁 己戊乙丙癸壬辛庚 蓬芮沖輔心柱任英 景生驚開杜傷死休 玄符合陰地天虎蛇 戌亥巳',
  '2025-11-07 15:30 立冬陰6上 癸壬辛庚戊乙丙丁己 癸壬辛庚戊乙丙丁 蓬芮沖輔心柱任英 休死傷杜開驚生景 合地蛇符虎玄陰天 午未寅',
  '2025-11-11 03:30 立冬陰9中 乙丙丁癸辛庚己戊壬 辛戊己丁庚丙乙癸 心英任沖柱芮蓬輔 驚杜休生死景開傷 玄符合陰地天虎蛇 戌亥申',
  '2025-11-16 02:30 立冬陰3下 庚己戊乙丁癸壬辛丙 丁辛壬戊癸己庚乙 心英任沖柱芮蓬輔 死傷開休景杜驚生 合地蛇符虎玄陰天 戌亥亥',
  '2025-11-22 12:30 小雪陰5上 壬辛庚己乙丙丁癸戊 己壬辛丙庚丁癸乙 輔蓬芮柱沖任英心 驚杜休生死景開傷 符合地玄蛇陰天虎 申酉申',
  '2025-11-26 00:30 小雪陰8中 丙丁癸壬庚己戊乙辛 丙丁癸壬庚己戊乙 蓬芮沖輔心柱任英 休死傷杜開驚生景 蛇虎天地陰合符玄 戌亥寅',
  '2025-11-30 23:30 小雪陰2下 己戊乙丙癸壬辛庚丁 己戊乙丙癸壬辛庚 蓬芮沖輔心柱任英 休死傷杜開驚生景 玄符合陰地天虎蛇 戌亥寅',
  '2025-12-07 09:30 大雪陰4上 辛庚己戊丙丁癸壬乙 己丙壬庚癸辛戊丁 沖心英芮任蓬輔柱 死傷開休景杜驚生 符合地玄蛇陰天虎 申酉亥',
  '2025-12-11 04:30 大雪陰7中 丁癸壬辛己戊乙丙庚 壬己丙癸乙丁辛戊 沖心英芮任蓬輔柱 生驚杜景休開傷死 虎天陰蛇玄地合符 戌亥申',
  '2025-12-16 03:30 大雪陰1下 戊乙丙丁壬辛庚己癸 辛丁戊庚乙己壬丙 柱輔蓬任芮英心沖 開景生傷驚死休杜 陰玄符天合虎蛇地 戌亥申',
  '2025-12-21 23:30 冬至陽1上 戊己庚辛癸丁丙乙壬 乙丙丁癸辛庚己戊 英任柱心輔沖芮蓬 傷開景死生休杜驚 天虎蛇陰地玄符合 申酉寅',
  '2025-06-05 17:53 小滿陽8下 庚辛壬癸丙乙戊己丁 壬丙己辛戊庚癸乙 沖心英芮任蓬輔柱 杜休死驚傷生景開 陰天虎玄蛇符合地 午未亥',
  '2025-12-07 05:01 小雪陰5上 壬辛庚己乙丙丁癸戊 壬辛庚己乙丙丁癸 蓬芮沖輔心柱任英 傷開景死生休杜驚 合地蛇符虎玄陰天 申酉巳',
  '2026-06-05 23:45 小滿陽5上 癸丁丙乙己庚辛壬戊 辛庚乙壬癸己丙丁 任柱輔英蓬心沖芮 生驚杜景休開傷死 合符玄地陰蛇虎天 午未寅',
  '2026-06-21 16:21 芒種陽6上 壬癸丁丙戊己庚辛乙 庚己丙辛壬戊丁癸 任柱輔英蓬心沖芮 開景生傷驚死休杜 玄陰天符虎合地蛇 辰巳寅',
  '2026-12-07 10:49 小雪陰8中 丙丁癸壬庚己戊乙辛 戊己壬乙丙庚癸丁 任柱輔英蓬心沖芮 傷開景死生休杜驚 玄符合陰地天虎蛇 申酉亥',
];
const ORDER = [1, 2, 3, 4, 6, 7, 8, 9];
const GOD1 = { 符: '值符', 蛇: '螣蛇', 陰: '太陰', 合: '六合', 虎: '白虎', 玄: '玄武', 地: '九地', 天: '九天' };
// 後天八卦的地支落宮（子坎、丑寅艮、卯震、辰巳巽、午離、未申坤、酉兌、戌亥乾）：旬空、驛馬標在哪一宮照這張表
const ZHI_GONG = { 子: 1, 丑: 8, 寅: 8, 卯: 3, 辰: 4, 巳: 4, 午: 9, 未: 2, 申: 2, 酉: 7, 戌: 6, 亥: 6 };
const parse = (line) => {
  const [date, time, ju, earth, sky, star, door, god, kh] = line.split(' ');
  const [y, m, d] = date.split('-').map(Number);
  const [h, mi] = time.split(':').map(Number);
  return { when: { y, m, d, h, mi }, ju, earth, sky, star, door, god, kong: kh.slice(0, 2), horse: kh[2] };
};
const charts = GOLDEN.map((line) => ({ line, g: parse(line), c: qimenChart(parse(line).when) }));
const at = (c) => `${c.when.y}-${c.when.m}-${c.when.d} ${c.when.h}:${c.when.mi}`;

test('104 張盤：定局、地盤、天盤、九星、八門、八神、旬空、驛馬逐宮和外部排盤一致', () => {
  assert.equal(GOLDEN.length, 104);
  for (const { g, c } of charts) {
    assert.equal(`${c.term}${c.yang ? '陽' : '陰'}${c.ju}${c.yuan}`, g.ju, at(c));
    assert.equal(ORDER.map((p) => c.palaces[p].earth).join('') + c.palaces[5].earth, g.earth, at(c));
    assert.equal(ORDER.map((p) => c.palaces[p].sky).join(''), g.sky, at(c));
    assert.equal(ORDER.map((p) => c.palaces[p].star.slice(1)).join(''), g.star, at(c));
    assert.equal(ORDER.map((p) => c.palaces[p].door[0]).join(''), g.door, at(c));
    assert.equal(ORDER.map((p) => c.palaces[p].god).join(''), [...g.god].map((x) => GOD1[x]).join(''), at(c));
    assert.equal(c.kong.join(''), g.kong, at(c));
    assert.equal(c.horse, g.horse, at(c));
    // 外部排盤只給地支；標到盤上的宮也要對（中宮永遠不標）
    assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8, 9].filter((p) => c.palaces[p].kong), ORDER.filter((p) => c.kong.some((z) => ZHI_GONG[z] === p)), at(c));
    assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8, 9].filter((p) => c.palaces[p].horse), [ZHI_GONG[c.horse]], at(c));
  }
  // 六個旬的空亡都出現過＝十二地支的落宮每一個都驗到
  assert.equal(new Set(charts.flatMap(({ c }) => c.kong)).size, 12);
  // 對照表要真的涵蓋 24 節氣 × 3 元＝72 種局，局數表每一格都驗到
  assert.equal(new Set(charts.map(({ c }) => `${c.term}${c.yuan}`)).size, 72);
  assert.deepEqual(new Set(charts.map(({ c }) => c.zhifu.from)), new Set([1, 2, 3, 4, 5, 6, 7, 8, 9]));
  assert.deepEqual(new Set(charts.map(({ c }) => c.zhishi.land)), new Set([1, 2, 3, 4, 5, 6, 7, 8, 9]));
});

test('定局：冬至到芒種陽遁、夏至到大雪陰遁；元看日柱的符頭（子午卯酉上元、寅申巳亥中元、辰戌丑未下元）', () => {
  assert.equal(TERMS.length, 24);
  const FU = { 子: '上', 午: '上', 卯: '上', 酉: '上', 寅: '中', 申: '中', 巳: '中', 亥: '中', 辰: '下', 戌: '下', 丑: '下', 未: '下' };
  // 連續 60 天的中午：六十甲子每個日柱都走過一次
  for (let k = 0; k < 60; k += 1) {
    const s = Solar.fromYmd(2025, 3, 1).next(k);
    const c = qimenChart({ y: s.getYear(), m: s.getMonth(), d: s.getDay(), h: 12, mi: 0 });
    const day = ganzhiIndex(c.pillars.day);
    assert.equal(ganzhiIndex(c.futou), day - (day % 5), c.pillars.day);
    assert.ok('甲己'.includes(c.futou[0]));
    assert.equal(c.yuan, FU[c.futou[1]], c.pillars.day);
    assert.equal(c.yang, TERMS.indexOf(c.term) < 12);
  }
  // 冬至當天交接以前還是大雪（陰遁），以後陽遁
  const dz = Solar.fromYmd(2025, 6, 1).getLunar().getJieQiTable()['冬至'];
  const before = qimenChart({ y: dz.getYear(), m: dz.getMonth(), d: dz.getDay(), h: dz.getHour(), mi: dz.getMinute() - 1 });
  const after = qimenChart({ y: dz.getYear(), m: dz.getMonth(), d: dz.getDay(), h: dz.getHour(), mi: dz.getMinute() + 1 });
  assert.deepEqual([before.term, before.yang, after.term, after.yang], ['大雪', false, '冬至', true]);
});

test('節氣交接那一刻換局（不是當天 0 點）；交接落在同一個時辰裡要講清楚前後各是哪個節氣', () => {
  // 2026 年大雪在 12 月 7 日 10:52:32 交接，那天乙卯（符頭甲寅＝中元）：小雪中元 8 局 → 大雪中元 7 局
  const at1052 = qimenChart({ y: 2026, m: 12, d: 7, h: 10, mi: 52 });
  const at1053 = qimenChart({ y: 2026, m: 12, d: 7, h: 10, mi: 53 });
  assert.deepEqual([at1052.term, at1052.ju, at1052.yuan, at1053.term, at1053.ju, at1053.yuan], ['小雪', 8, '中', '大雪', 7, '中']);
  assert.equal(at1053.termAt, '2026-12-07 10:52');
  assert.equal(at1052.termAt, '2026-11-22 15:23');
  const edge = { at: '10:52', full: '2026-12-07 10:52', before: '小雪', after: '大雪' };
  // 巳時（9～11 點）裡交接：前半段、後半段都提醒
  assert.deepEqual(qimenChart({ y: 2026, m: 12, d: 7, h: 9, mi: 0 }).edge, edge);
  assert.deepEqual(at1052.edge, edge);
  assert.deepEqual(at1053.edge, edge);
  assert.equal(qimenChart({ y: 2026, m: 12, d: 7, h: 8, mi: 59 }).edge, null);
  assert.equal(qimenChart({ y: 2026, m: 12, d: 7, h: 11, mi: 0 }).edge, null);
  // 0 點屬於前一天 23 點開始的子時：交接不在這個子時裡就不提醒
  assert.equal(qimenChart({ y: 2026, m: 12, d: 8, h: 0, mi: 10 }).edge, null);
  // 子時跨過半夜：2024 年大雪在 12 月 6 日 23:17 交接，隔天 0 點半還在同一個子時；要帶日期，不然會以為是 7 日 23:17
  const midnight = { at: '23:17', full: '2024-12-06 23:17', before: '小雪', after: '大雪' };
  assert.deepEqual(qimenChart({ y: 2024, m: 12, d: 7, h: 0, mi: 30 }).edge, midnight);
  assert.deepEqual(qimenChart({ y: 2024, m: 12, d: 6, h: 23, mi: 10 }).edge, midnight);
  assert.equal(qimenChart({ y: 2024, m: 12, d: 6, h: 22, mi: 59 }).edge, null);
});

test('夜子時跟「子時換日」：預設 23 點起算隔天；選 0 點換日時日柱用當天、時柱照萬年曆', () => {
  const late = { y: 2024, m: 1, d: 15, h: 23, mi: 30 };
  const s1 = qimenChart(late);
  const s2 = qimenChart(late, { sect: 2 });
  // 隔天己卯（符頭己卯＝上元）→ 小寒上元 2 局；當天戊寅（符頭甲戌＝下元）→ 小寒下元 5 局
  assert.deepEqual([s1.pillars.day, s1.pillars.hour, s1.ju, s1.yuan], ['己卯', '甲子', 2, '上']);
  assert.deepEqual([s2.pillars.day, s2.pillars.hour, s2.ju, s2.yuan], ['戊寅', '甲子', 5, '下']);
  assert.equal(s1.sect, 1);
  assert.equal(s2.sect, 2);
  // 過了午夜兩派一樣
  const next = qimenChart({ y: 2024, m: 1, d: 16, h: 0, mi: 30 }, { sect: 2 });
  assert.deepEqual([next.pillars.day, next.ju], ['己卯', 2]);
});

test('中五宮寄坤：天禽跟著天芮轉、中宮的地盤干一起上天盤；旬首在中宮時值符是天禽、值使是死門；值使落中五也寄坤', () => {
  for (const { c } of charts) {
    const rui = RING.find((p) => c.palaces[p].star === '天芮');
    assert.equal(c.palaces[rui].star2, '天禽', at(c));
    assert.equal(c.palaces[rui].sky2, c.palaces[5].earth, at(c));
    assert.equal(RING.filter((p) => c.palaces[p].star2).length, 1);
    assert.equal(c.palaces[5].star, undefined);
    if (c.zhifu.from === 5) assert.deepEqual([c.zhifu.star, c.zhishi.door], ['天禽', '死門'], at(c));
    else assert.deepEqual([c.zhifu.star, c.zhishi.door], [STAR_HOME[c.zhifu.from], DOOR_HOME[c.zhifu.from]], at(c));
    assert.equal(c.zhishi.at, c.zhishi.land === 5 ? 2 : c.zhishi.land, at(c));
    assert.equal(c.palaces[c.zhishi.at].door, c.zhishi.door, at(c));
    assert.ok(c.palaces[c.zhishi.at].zhishi);
    // 值符星落在時干的宮（時干是甲就找旬首的六儀；落中五寄坤）
    const lead = c.pillars.hour[0] === '甲' ? c.xunYi : c.pillars.hour[0];
    const p = Number(Object.keys(c.palaces).find((q) => c.palaces[q].earth === lead));
    assert.equal(c.zhifu.at, p === 5 ? 2 : p, at(c));
    assert.ok(c.palaces[c.zhifu.at].zhifu);
  }
});

test('轉盤：九星、八門照八宮的順時針次序整圈一起轉；值符神在值符星那一宮，陽遁順時針、陰遁逆時針', () => {
  const ringOf = (c, key) => RING.map((p) => c.palaces[p][key]);
  const rotations = (list) => list.map((_, k) => [...list.slice(k), ...list.slice(0, k)].join());
  const stars = rotations(RING.map((p) => STAR_HOME[p]));
  const doors = rotations(RING.map((p) => DOOR_HOME[p]));
  for (const { c } of charts) {
    assert.ok(stars.includes(ringOf(c, 'star').join()), at(c));
    assert.ok(doors.includes(ringOf(c, 'door').join()), at(c));
    const i = RING.indexOf(c.zhifu.at);
    const gods = GODS.map((_, k) => c.palaces[RING[(i + (c.yang ? k : 8 - k)) % 8]].god);
    assert.deepEqual(gods, GODS, at(c));
    // 天盤干就是星從原宮帶過來的地盤干
    for (const p of RING) {
      const home = Number(Object.keys(STAR_HOME).find((q) => STAR_HOME[q] === c.palaces[p].star));
      assert.equal(c.palaces[p].sky, c.palaces[home].earth, at(c));
    }
  }
});

test('伏吟、反吟：星（門）都在原位或都在對面時提醒', () => {
  const OPP = { 1: 9, 9: 1, 2: 8, 8: 2, 3: 7, 7: 3, 4: 6, 6: 4 };
  const seen = { fuStar: 0, fanStar: 0, fuDoor: 0, fanDoor: 0 };
  // 2026 年頭三個月逐時辰找：四種情況都要出現
  for (let k = 0; k < 90 * 12; k += 1) {
    const t = new Date(Date.UTC(2026, 0, 1, 1 + 2 * k));
    const c = qimenChart({ y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate(), h: t.getUTCHours(), mi: 30 });
    const home = (key, map) => RING.every((p) => c.palaces[p][key] === map[p]);
    const opposite = (key, map) => RING.every((p) => c.palaces[p][key] === map[OPP[p]]);
    assert.equal(c.fu.star, home('star', STAR_HOME));
    assert.equal(c.fan.star, opposite('star', STAR_HOME));
    assert.equal(c.fu.door, home('door', DOOR_HOME));
    assert.equal(c.fan.door, opposite('door', DOOR_HOME));
    const notes = chartNotes(c).join('');
    assert.equal(notes.includes('九星伏吟'), c.fu.star);
    assert.equal(notes.includes('九星反吟'), c.fan.star);
    assert.equal(notes.includes('八門伏吟'), c.fu.door);
    assert.equal(notes.includes('八門反吟'), c.fan.door);
    seen.fuStar += c.fu.star;
    seen.fanStar += c.fan.star;
    seen.fuDoor += c.fu.door;
    seen.fanDoor += c.fan.door;
    // 甲時：時干藏在旬首底下，值符不動＝星伏吟
    if (c.pillars.hour[0] === '甲') assert.ok(c.fu.star && c.fu.door, at(c));
  }
  assert.ok(Object.values(seen).every((n) => n > 0), JSON.stringify(seen));
});

test('年命落宮：出生年干在天盤哪一宮（甲年找旬首六儀）；中宮的干跟著天芮', () => {
  const c = qimenChart({ y: 2026, m: 12, d: 7, h: 14, mi: 35 });
  // 大雪陰遁 7 局中元、癸未時：天盤 1 壬、2 己、3 丙、4 癸（＋中宮庚）、6 乙、7 丁、8 辛、9 戊
  assert.deepEqual(RING.map((p) => c.palaces[p].sky).join(''), '壬辛丙癸戊己丁乙');
  const bing = yearLife(c, '丙寅');
  assert.deepEqual([bing.stem, bing.hidden, bing.p, bing.dir, bing.gua, bing.tone, bing.word], ['丙', false, 3, '東', '震', 'bad', '卡']);
  assert.deepEqual([yearLife(c, '甲子').stem, yearLife(c, '甲子').hidden, yearLife(c, '甲子').p], ['戊', true, 9]);
  assert.deepEqual([yearLife(c, '甲寅').stem, yearLife(c, '甲寅').p], ['癸', 4]);
  // 庚是中宮的地盤干，跟著天芮（巽 4）上天盤
  assert.deepEqual([yearLife(c, '庚午').stem, yearLife(c, '庚午').p], ['庚', 4]);
  // 六十個年柱都找得到、而且就在那個干所在的宮；讀法和那一宮一樣
  for (let i = 0; i < 60; i += 1) {
    const gz = '甲乙丙丁戊己庚辛壬癸'[i % 10] + '子丑寅卯辰巳午未申酉戌亥'[i % 12];
    const r = yearLife(c, gz);
    assert.ok(RING.includes(r.p), gz);
    assert.ok([c.palaces[r.p].sky, c.palaces[r.p].sky2].includes(r.stem), gz);
    assert.equal(r.gz, gz);
    assert.deepEqual({ ...r, gz: undefined, stem: undefined, hidden: undefined }, { ...palaceReading(c, r.p), gz: undefined, stem: undefined, hidden: undefined });
  }
  assert.throws(() => yearLife(c, '甲丑'), /不是干支/);
});

test('一宮順不順：門 ±2（景門 +1、杜門 −1）加星、神各 ±1；旬空、驛馬、天禽另外說明', () => {
  const c = qimenChart({ y: 2026, m: 12, d: 7, h: 14, mi: 35 });
  const DS = { 開門: 2, 休門: 2, 生門: 2, 景門: 1, 杜門: -1, 傷門: -2, 驚門: -2, 死門: -2 };
  const L = { good: 1, bad: -1 };
  for (const { c: x } of charts) {
    for (const p of RING) {
      const r = palaceReading(x, p);
      const q = x.palaces[p];
      assert.equal(r.score, DS[q.door] + L[STAR[q.star].luck] + L[GOD[q.god].luck], at(x));
      assert.equal(r.tone, r.score >= 2 ? 'good' : r.score <= -2 ? 'bad' : 'mid');
      assert.equal(r.word, TONE_WORD[r.tone]);
      assert.equal(r.lines.length, q.star2 ? 4 : 3);
      assert.equal(r.lines[0], `${q.door}：${DOOR[q.door].text}`);
      assert.equal(r.notes.some((n) => n.includes('旬空')), q.kong);
      assert.equal(r.notes.some((n) => n.includes('驛馬')), q.horse);
    }
  }
  // 西北（乾 6）開門＋天任＋九地＝4；北（坎 1）休門＋天沖＋玄武＝2；東北（艮 8）生門＋天輔＋白虎＝2
  assert.deepEqual(goodDirections(c).map((r) => [r.dir, r.score]), [['西北', 4], ['北', 2], ['東北', 2]]);
  const kun = palaceReading(c, 2);
  assert.ok(kun.notes[0].startsWith('這一宮旬空'));
  const xun = palaceReading(c, 4);
  assert.ok(xun.lines.some((l) => l.startsWith('天禽：')));
  assert.ok(xun.notes[0].startsWith('驛馬在這一宮'));
  assert.throws(() => palaceReading(c, 5), /中宮/);
  assert.throws(() => palaceReading(c, 10), /中宮/);
  for (const { c: x } of charts) {
    const good = goodDirections(x);
    // 沒空的在前、旬空的在後；同一群裡分數由高到低
    assert.ok(good.every((r, i) => r.tone === 'good' && r.kong === x.palaces[r.p].kong && (i === 0 || good[i - 1].kong < r.kong || (good[i - 1].kong === r.kong && good[i - 1].score >= r.score))));
    assert.equal(good.length, RING.filter((p) => palaceReading(x, p).tone === 'good').length);
  }
});

test('比較順的方向：旬空的宮排到最後（分數沒算旬空，好事容易落空）；說明寫出沒算進去的項目（E1）', () => {
  // 2026-12-01 05:10：西北（乾）分數 4 但旬空，東北（艮）2 沒空。以前照分數把旬空的西北排第一
  const c = qimenChart({ y: 2026, m: 12, d: 1, h: 5, mi: 10 });
  assert.deepEqual(goodDirections(c).map((r) => [r.dir, r.score, r.kong]), [['東北', 2, false], ['西北', 4, true]]);
  assert.ok(palaceReading(c, 6).notes.some((n) => n.startsWith('這一宮旬空')));
  assert.match(QIMEN_HELP.join(''), /格局（吉格、凶格）、十干克應、門迫、擊刑、入墓都沒有算進去/);
});

test('文字：九宮、九星、八門、八神、三奇六儀齊全，說明不空白', () => {
  assert.deepEqual(Object.keys(PALACE).map(Number), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.deepEqual(new Set(Object.keys(STAR)), new Set(Object.values(STAR_HOME)));
  assert.deepEqual(new Set(Object.keys(DOOR)), new Set(Object.values(DOOR_HOME)));
  assert.deepEqual(Object.keys(GOD), GODS);
  assert.deepEqual(Object.keys(STEM).join(''), '乙丙丁戊己庚辛壬癸');
  // 六儀的名字要和年命用的旬首一致（甲子年看戊、甲戌年看己…甲寅年看癸）
  assert.deepEqual(Object.values(STEM).map((x) => x.name), ['日奇', '月奇', '星奇', '甲子戊', '甲戌己', '甲申庚', '甲午辛', '甲辰壬', '甲寅癸']);
  for (const [gz, stem] of [['甲子', '戊'], ['甲戌', '己'], ['甲申', '庚'], ['甲午', '辛'], ['甲辰', '壬'], ['甲寅', '癸']]) {
    assert.equal(yearLife(qimenChart({ y: 2026, m: 12, d: 7, h: 14, mi: 35 }), gz).stem, stem);
    assert.equal(STEM[stem].name, gz + stem);
  }
  for (const t of [...Object.values(STAR).map((x) => x.text), ...Object.values(DOOR).map((x) => x.text), ...Object.values(GOD).map((x) => x.text), ...Object.values(STEM).map((x) => x.text), ...QIMEN_HELP, ...QIMEN_SCHOOLS]) {
    assert.ok(t.length > 10 && !/undefined|null/.test(t), t);
  }
  // 三吉門、吉凶星神照通說分類
  assert.deepEqual(Object.keys(DOOR).filter((k) => DOOR[k].luck === 'good'), ['開門', '休門', '生門']);
  assert.deepEqual(Object.keys(STAR).filter((k) => STAR[k].luck === 'bad'), ['天蓬', '天英', '天芮', '天柱']);
  assert.deepEqual(Object.keys(GOD).filter((k) => GOD[k].luck === 'bad'), ['螣蛇', '白虎', '玄武']);
});

test('干支序號：六十甲子來回一致，不存在的干支丟錯', () => {
  for (let i = 0; i < 60; i += 1) {
    const gz = '甲乙丙丁戊己庚辛壬癸'[i % 10] + '子丑寅卯辰巳午未申酉戌亥'[i % 12];
    assert.equal(ganzhiIndex(gz), i);
  }
  for (const bad of ['甲丑', '乙子', 'AB', '', '甲子子', null, undefined, 12]) assert.throws(() => ganzhiIndex(bad), /不是干支/, String(bad));
});

test('輸入不對要丟錯（不靜靜排出一張錯的盤）', () => {
  const ok = { y: 2026, m: 12, d: 7, h: 14, mi: 35 };
  for (const bad of [{ ...ok, m: 13 }, { ...ok, m: 0 }, { ...ok, m: 2, d: 30 }, { ...ok, d: 0 }, { ...ok, h: 24 }, { ...ok, h: -1 }, { ...ok, mi: 60 }, { ...ok, y: 1899 }, { ...ok, y: 2101 }, { ...ok, d: 7.5 }, { ...ok, y: '2026' }]) {
    assert.throws(() => qimenChart(bad), /時間不對/, JSON.stringify(bad));
  }
  assert.throws(() => qimenChart(ok, { sect: 3 }), /子時換日/);
  // 分鐘沒給就當整點
  assert.deepEqual(qimenChart({ y: 2026, m: 12, d: 7, h: 14 }).when, { y: 2026, m: 12, d: 7, h: 14, mi: 0 });
});
