// 朗讀：文字換成唸得順的說法、切短句、朗讀稿內容、只挑內建語音（雲端語音會把文字送出去）。離線可跑。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { speakable, chunks, storyText, verdictScript } from '../js/core/speech.js';
import { pickVoice } from '../js/ui/speak.js';

test('符號換成唸得順的說法', () => {
  assert.equal(speakable('11/26（四）・農曆十月十八・甲辰日'), '11月26日星期四，農曆十月十八，甲辰日');
  assert.equal(speakable('好時段：13:00～15:00、9:30'), '好時段：13點到15點、9點30分');
  assert.equal(speakable('07:00–08:59 宜談事情；12:05'), '7點到8點59分 宜談事情；12點05分');
  assert.equal(speakable('水星逆行 11/7–12/6「合約」／交通'), '水星逆行 11月7日到12月6日合約或交通');
  // 有寫年份的日期（今年的運從 2027/2/4 立春起算）：以前會唸成「2027月2日/4」
  assert.equal(speakable('2027/2/4 立春・國曆 1/5–2/3'), '2027年2月4日 立春，國曆 1月5日到2月3日');
});

test('切短句：句號後切、太長的從逗號切，每段不超過上限，內容不掉字', () => {
  const long = `${'今天適合整理桌面，'.repeat(20)}晚上早點睡。明天見！`;
  const parts = chunks(long, 50);
  assert.ok(parts.length > 3);
  for (const p of parts) assert.ok(p.length <= 50, p);
  assert.equal(parts.join(''), long);
  assert.deepEqual(chunks('第一句。第二句？第三句！'), ['第一句。', '第二句？', '第三句！']);
});

test('運勢的朗讀稿：唸日期、等級、為什麼和「老師說」那一段，時間唸得順（不唸「零七點」），句子都不長；沒有把握高低時不留空的逗號', () => {
  const story = {
    lead: '今天偏順，照計畫走：大事穩穩推，不貪快。',
    paras: [{ k: '工作', text: '貴人到，宜請教、進修。' }, { k: '時機', text: '07:00–08:59 宜談事情；15:00–16:59 宜求財。今天喜神在東北、財神在正東，談事情、見客戶往這兩邊去。' }],
    gap: '沒填出生時間：八字只看年、月、日，占星少看月亮和上升，補上更準。',
  };
  const parts = verdictScript({ title: '早安，小明', dateLine: '11/26（四）・農曆十月十八', level: '偏順', why: '八字看順，占星好壞參半', sure: '把握普通', story });
  const all = parts.join('');
  for (const s of ['早安，小明。11月26日星期四，農曆十月十八。', '偏順：八字看順，占星好壞參半，把握普通。', '今天偏順，照計畫走：大事穩穩推，不貪快。', '工作：貴人到，宜請教、進修。', '7點到8點59分 宜談事情', '15點到16點59分 宜求財', '喜神在東北']) {
    assert.ok(all.includes(s), s);
  }
  assert.ok(!/0\d點/.test(all), all);
  assert.ok(!all.includes('出生時間'), '少看了什麼是小字說明，不是老師的話');
  for (const p of parts) assert.ok(p.length <= 100, p);
  assert.ok(verdictScript({ title: '早安', dateLine: '12/23（三）', level: '平', why: '八字、占星都沒有明顯的好壞', story }).join('').includes('平：八字、占星都沒有明顯的好壞。今天偏順'));
  assert.equal(storyText({ lead: '', paras: [] }), '');
});

test('挑語音：只用裝置內建的中文語音（台灣優先），只有雲端語音時不唸', () => {
  const v = (name, lang, localService) => ({ name, lang, localService });
  assert.equal(pickVoice([v('Google 國語', 'zh-TW', false), v('Mei-Jia', 'zh-TW', true)]).voice.name, 'Mei-Jia');
  assert.equal(pickVoice([v('Sin-ji', 'zh-HK', true), v('Tingting', 'zh-CN', true)]).voice.name, 'Sin-ji');
  assert.equal(pickVoice([v('Samantha', 'en-US', true), v('Tingting', 'zh_CN', true)]).voice.name, 'Tingting');
  assert.deepEqual(pickVoice([v('Google 國語', 'zh-TW', false), v('Samantha', 'en-US', true)]), { voice: null, known: true });
  assert.deepEqual(pickVoice([]), { voice: null, known: false });
});
