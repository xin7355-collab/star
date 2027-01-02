// 找功能（12/8 介面盤點 #232）：命盤的「找功能・看全部工具」裡打字找，例如「大運」「農民曆」，點了直接帶到那一段。
// 以前要先知道「大運在八字命盤裡、八字命盤在命理核心那一排、農民曆在最下面」：
// 19 個工具、4 個分頁、幾十張卡，只能一個一個點開找。
// 第一次打字才載入（不算進第一次打開的下載量）；全部在手機上比對，不連外。
//
// 每一筆：name 結果上顯示的名字（和畫面上的標題一致，點過去認得出來）、where 在哪裡、
// keys 使用者會打的說法（台灣常見叫法、同義詞）、go 要去哪：
//   命盤的工具 { tool, focus?, topic? }；其他分頁 { view, focus?, panel?, unit? }。
// focus 是那一段的 id：tests/e2e 逐筆點過，確認每一筆都真的到得了、看得到（改了卡片 id 會紅）；
// tests/find-index.test.js 確認 tool、topic、panel、unit 都是現有的。

import { tw } from './zh.js';

// 來找的人打的是「我不是屬兔嗎」，不是「生肖」。十二個字直接寫在這裡：為了它們去載 calendar.js 會帶進整套曆法（和那邊一不一樣由測試核對）
const ANIMALS = [...'鼠牛虎兔龍蛇馬羊猴雞狗豬'].map((a) => `屬${a}`);

export const FEATURES = [
  // ── 命盤：整體分析
  { name: '綜合解讀', where: '命盤', keys: ['綜合', '總覽', '整體', '多系統', '老師解盤', '解盤'], go: { tool: 'reading' } },
  { name: '一張圖看完（存成圖）', where: '命盤・綜合解讀', keys: ['圖卡', '全解析', '解析圖', '存圖', '存成圖', '海報', '傳給家人'], go: { tool: 'reading', focus: 'reading-overview' } },
  { name: '整本報告（存成 PDF）', where: '命盤・綜合解讀', keys: ['pdf', '報告', '列印', '印出來', '整本', '命書'], go: { tool: 'reading', focus: 'reading-report' } },
  { name: '各系統怎麼說', where: '命盤・綜合解讀', keys: ['各系統', '每個系統', '原始資料'], go: { tool: 'reading', focus: 'reading-systems' } },
  { name: '財運（正財、偏財）', where: '命盤・人生專題', keys: ['財運', '正財', '偏財', '賺錢', '錢', '財庫', '投資', '副業', '守財'], go: { tool: 'topics', topic: 'money', focus: 'topic-master' } },
  { name: '感情與婚姻', where: '命盤・人生專題', keys: ['感情', '桃花', '姻緣', '婚姻', '戀愛', '正緣', '結婚'], go: { tool: 'topics', topic: 'love', focus: 'topic-master' } },
  { name: '貴人與人際', where: '命盤・人生專題', keys: ['貴人', '人際', '人脈', '小人', '朋友'], go: { tool: 'topics', topic: 'helpers', focus: 'topic-master' } },
  { name: '置產與居家', where: '命盤・人生專題', keys: ['置產', '買房', '房子', '房產', '不動產', '居家'], go: { tool: 'topics', topic: 'home', focus: 'topic-master' } },
  { name: '考試與進修', where: '命盤・人生專題', keys: ['考試', '讀書', '唸書', '升學', '學業', '進修', '文昌', '國考'], go: { tool: 'topics', topic: 'study', focus: 'topic-master' } },
  { name: '健康保養', where: '命盤・人生專題', keys: ['健康', '身體', '保養', '生病', '養生'], go: { tool: 'topics', topic: 'health', focus: 'topic-master' } },
  { name: '交叉分析', where: '命盤', keys: ['交叉', '各系統比較', '並列', '同一段時間'], go: { tool: 'cross' } },
  // 排盤設定在每個工具上面都有：帶到分頁就好，不寫 tool，才不會把正在看的工具換掉
  { name: '排盤設定（生肖從哪天換、改回預設）', where: '命盤', keys: ['排盤設定', '生肖', '屬什麼', '屬相', ...ANIMALS, '立春換年', '派別', '中州派', '換日', '子時', '真太陽時', '校正', '預設'], go: { view: 'destiny', focus: 'chart-settings' } },
  // ── 命盤：工作
  { name: '工作與未來方向', where: '命盤', keys: ['工作', '事業', '換工作', '轉職', '轉行', '職業', '求職', '未來方向', '退伍', '軍職'], go: { tool: 'career' } },
  { name: '適合什麼工作', where: '命盤・工作與未來方向', keys: ['天賦', '適合的工作', '職業性向', '適合做什麼'], go: { tool: 'career', focus: 'job-talent' } },
  { name: '工作運：每一年的時機', where: '命盤・工作與未來方向', keys: ['工作運', '事業運', '升遷', '什麼時候換工作'], go: { tool: 'career', focus: 'job-timeline' } },
  { name: '興趣與性格測驗', where: '命盤・工作與未來方向', keys: ['測驗', '性格測驗', '興趣測驗', '個性測驗', '五大性格', '何倫', 'mbti'], go: { tool: 'career', focus: 'quiz-card' } },
  // ── 命盤：時空風水、人與生活
  { name: '開運佈置', where: '命盤', keys: ['開運', '風水', '擺設', '財位', '財庫', '招財', '佈置', '布置'], go: { tool: 'fengshui' } },
  { name: '九宮飛星', where: '命盤・開運佈置', keys: ['飛星', '五黃', '二黑', '流年飛星', '年星', '今年財位'], go: { tool: 'fengshui', focus: 'fs-flying' } },
  { name: '宅盤（房子座向）', where: '命盤・開運佈置', keys: ['宅盤', '座向', '坐向', '玄空', '房子方位'], go: { tool: 'fengshui', focus: 'fs-house' } },
  { name: '方位（手機羅盤）', where: '命盤・開運佈置', keys: ['方位', '羅盤', '指南針', '吉方', '命卦', '東四命', '西四命', '床頭', '書桌'], go: { tool: 'fengshui', focus: 'fs-direction' } },
  { name: '風水化解', where: '命盤・開運佈置', keys: ['化解', '格局不好', '破解', '改運'], go: { tool: 'fengshui', focus: 'fs-fix' } },
  { name: '奇門遁甲（往哪走、哪個時辰順）', where: '命盤', keys: ['奇門', '遁甲', '時家奇門', '往哪走', '往哪個方向', '哪個時辰順', '現在順不順'], go: { tool: 'qimen' } },
  { name: '九宮盤', where: '命盤・奇門遁甲', keys: ['九宮盤', '年命', '八門', '值符', '值使'], go: { tool: 'qimen', focus: 'qimen-chart' } },
  { name: '家人關係', where: '命盤', keys: ['家人', '家庭', '親子', '父母', '小孩', '孩子', '兄弟姊妹', '房間'], go: { tool: 'family' } },
  { name: '我需要的人', where: '命盤', keys: ['需要的人', '需要哪些人', '五種人', '誰能幫我', '靠誰', '貴人是誰', '貴人生肖'], go: { tool: 'people' } },
  { name: '人生階段（哪個十年找誰）', where: '命盤・我需要的人', keys: ['人生階段', '哪個十年', '這十年', '下個十年'], go: { tool: 'people', focus: 'people-stages' } },
  { name: '卡關時先找誰', where: '命盤・我需要的人', keys: ['卡關', '找誰', '找誰幫忙', '求助', '找人商量'], go: { tool: 'people', focus: 'people-stuck' } },
  { name: '弱點要誰補', where: '命盤・我需要的人', keys: ['弱點', '盲點', '缺點', '互補', '誰能補', '補我的弱點'], go: { tool: 'people', focus: 'people-weak' } },
  { name: '查剛認識的人', where: '命盤・我需要的人', keys: ['剛認識', '新認識', '新朋友', '臨時查', '查一個人', '對方生日', '他是哪一種人'], go: { tool: 'people', focus: 'people-quick' } },
  { name: '時辰不確定', where: '命盤', keys: ['不知道出生時間', '出生時間', '時辰對照', '不知道時辰'], go: { tool: 'hours' } },
  { name: '推測時辰', where: '命盤・時辰不確定', keys: ['推時辰', '時辰推測', '推測出生時間'], go: { tool: 'hours', focus: 'hours-guess' } },
  { name: '掌紋', where: '命盤', keys: ['手相', '斷掌', '感情線', '智慧線', '生命線', '事業線'], go: { tool: 'palm' } },
  // ── 命盤：八字
  { name: '八字命盤', where: '命盤', keys: ['八字', '四柱', '排盤', '命盤', '日主', '天干地支'], go: { tool: 'bazi', focus: 'bazi-chart' } },
  { name: '喜用神', where: '命盤・八字命盤', keys: ['喜用', '用神', '忌神', '五行', '缺什麼', '五行缺', '調候', '幸運五行'], go: { tool: 'bazi', focus: 'bazi-yongshen' } },
  { name: '用過去的年份核對喜用神', where: '命盤・八字命盤', keys: ['三種取法', '扶抑', '調候法', '格局法', '改選喜用神', '換喜用神', '喜用神準不準', '過去的年份', '校準'], go: { tool: 'bazi', focus: 'ys-past' } },
  { name: '十神', where: '命盤・八字命盤', keys: ['十神關係', '比肩', '劫財', '食神', '傷官', '七殺', '偏印', '正印', '正官'], go: { tool: 'bazi', focus: 'bazi-shishen' } },
  { name: '格局', where: '命盤・八字命盤', keys: ['八字格局', '月令', '成格', '破格'], go: { tool: 'bazi', focus: 'bazi-geju' } },
  { name: '神煞', where: '命盤・八字命盤', keys: ['桃花星', '驛馬', '華蓋', '天乙貴人', '羊刃', '魁罡', '紅鸞', '天喜'], go: { tool: 'bazi', focus: 'bazi-shensha' } },
  { name: '大運', where: '命盤・八字命盤', keys: ['十年運', '大運流年', '交運', '換大運'], go: { tool: 'bazi', focus: 'bazi-dayun' } },
  // ── 命盤：人生時間軸
  { name: '人生時間軸', where: '命盤', keys: ['流年', '今年運勢', '明年運勢', '明年', '未來十年', '未來 10 年', '時間軸'], go: { tool: 'liunian', focus: 'life-line' } },
  { name: '犯太歲', where: '命盤・人生時間軸', keys: ['太歲', '沖太歲', '安太歲', '值太歲', '害太歲', '白虎'], go: { tool: 'liunian', focus: 'liunian-taisui' } },
  { name: '接下來 12 個月', where: '命盤・人生時間軸', keys: ['流月', '每個月', '這個月', '下個月', '月運'], go: { tool: 'liunian', focus: 'life-months' } },
  { name: '加到手機行事曆', where: '命盤・人生時間軸', keys: ['行事曆', '日曆', '提醒我', 'ics'], go: { tool: 'liunian', focus: 'liunian-ics' } },
  // ── 命盤：紫微
  { name: '紫微命盤', where: '命盤', keys: ['紫微', '斗數', '紫微斗數', '命宮', '身宮', '四化', '化祿', '化忌'], go: { tool: 'ziwei' } },
  { name: '十二宮', where: '命盤・紫微命盤', keys: ['12 宮', '宮位', '財帛宮', '夫妻宮', '官祿宮', '疾厄宮', '遷移宮', '田宅宮'], go: { tool: 'ziwei', focus: 'palace-map' } },
  { name: '紫微格局', where: '命盤・紫微命盤', keys: ['三方四正', '機月同梁', '殺破狼', '主星'], go: { tool: 'ziwei', focus: 'ziwei-pattern' } },
  { name: '大限', where: '命盤・紫微命盤', keys: ['紫微大限', '十年大限'], go: { tool: 'ziwei', focus: 'ziwei-decades' } },
  { name: '紫微流年流月', where: '命盤・紫微命盤', keys: ['流日', '紫微流年', '紫微流月', '斗君'], go: { tool: 'ziwei', focus: 'ziwei-flow' } },
  // ── 命盤：命理核心的其他系統
  { name: '人類圖', where: '命盤', keys: ['人體圖', '生產者', '投射者', '顯示者', '反映者', '內在權威', '人生角色', '閘門', 'human design'], go: { tool: 'humandesign' } },
  { name: '姓名分析', where: '命盤', keys: ['姓名', '名字', '改名', '筆畫', '五格', '三才', '81 數理', '藝名', '筆名'], go: { tool: 'name' } },
  { name: '血型', where: '命盤', keys: ['a 型', 'b 型', 'o 型', 'ab 型'], go: { tool: 'blood' } },
  { name: '瑪雅曆', where: '命盤', keys: ['瑪雅', '銀河印記', 'kin', '13 月亮曆', '圖騰', '波符', '五大神諭'], go: { tool: 'maya' } },
  { name: '瑪雅密碼', where: '命盤・瑪雅曆', keys: ['瑪雅密碼'], go: { tool: 'maya', focus: 'maya-code-master' } },
  { name: '銀河印記合盤', where: '命盤・瑪雅曆', keys: ['瑪雅合盤'], go: { tool: 'maya', focus: 'maya-pair' } },
  { name: '生命靈數', where: '命盤', keys: ['靈數', '數字命理', '主命數', '空缺數', '生日數字'], go: { tool: 'numerology' } },
  { name: '袁天罡稱骨', where: '命盤', keys: ['稱骨', '骨重', '幾兩', '袁天罡'], go: { tool: 'chenggu' } },
  // ── 運勢（unit：今天、這個月、今年；挑日子那一條不分長度，不寫）
  { name: '今天的運勢', where: '運勢', keys: ['今日', '今天', '運勢', '每日運勢', '今天運勢', '今日運勢', '今天要注意', '明天', '這週', '本週運勢', '未來 7 天', '時運', '星座運勢'], go: { view: 'today', unit: 'day' } },
  { name: '這個月的運勢', where: '運勢・這個月', keys: ['本月', '本月運勢', '這個月運勢', '下個月運勢'], go: { view: 'today', unit: 'month' } },
  { name: '今年的運勢', where: '運勢・今年', keys: ['今年', '今年順不順', '未來 7 年'], go: { view: 'today', unit: 'year' } },
  { name: '吉時表', where: '運勢・今天', keys: ['吉時', '幾點', '好時辰', '時辰吉凶'], go: { view: 'today', unit: 'day', focus: 'today-hours' } },
  { name: '偏財運與幸運號碼', where: '運勢・今天', keys: ['偏財運', '幸運號碼', '財神方位', '今日號碼'], go: { view: 'today', unit: 'day', focus: 'today-luck' } },
  { name: '今日幸運小物', where: '運勢・今天', keys: ['幸運小物', '幸運色', '開運色', '幸運物', '穿什麼顏色'], go: { view: 'today', unit: 'day', focus: 'today-lucky' } },
  { name: '我的行運', where: '運勢・今天', keys: ['行運', '行星', '星象', '土星回歸', '木星', '冥王星'], go: { view: 'today', unit: 'day', focus: 'my-transits' } },
  { name: '太陽回歸盤', where: '運勢・今年', keys: ['太陽回歸', '回歸盤', '生日盤', '生日運勢'], go: { view: 'today', unit: 'year', focus: 'solar-return' } },
  { name: '挑日子（擇日）', where: '運勢', keys: ['擇日', '好日子', '吉日', '結婚日', '搬家', '入厝', '開工', '開幕', '簽約', '動土'], go: { view: 'today', focus: 'choose-day' } },
  { name: '近期提醒', where: '運勢・挑日子', keys: ['提醒', '水逆', '水星逆行', '逆行', '天象', '日蝕', '月蝕', '滿月', '新月'], go: { view: 'today', focus: 'reminders' } },
  { name: '農民曆', where: '運勢・挑日子', keys: ['黃曆', '通書', '宜忌', '沖煞', '胎神', '今日宜忌', '彭祖百忌'], go: { view: 'today', focus: 'almanac' } },
  // ── 占卜
  { name: '解惑（問一卦）', where: '占卜', keys: ['解惑', '問事', '問卦', '卜卦', '起卦', '易經占卜', '梅花易數', '梅花', '六爻', '易經', '周易', '擲銅錢', '金錢卦'], go: { view: 'oracle', panel: 'jiehuo' } },
  { name: '塔羅', where: '占卜', keys: ['塔羅牌', '抽牌', '牌陣', '今日一張', '自訂牌組', '二選一', '選哪一個', '凱爾特十字'], go: { view: 'oracle', panel: 'tarot' } },
  { name: '樂透選號', where: '占卜', keys: ['樂透', '大樂透', '威力彩', '今彩539', '539', '選號', '彩券', '中獎機率', '哪天偏財旺', '這七天的偏財'], go: { view: 'oracle', panel: 'lotto' } },
  { name: '配對', where: '占卜', keys: ['合盤', '合婚', '速配', '星座配對', '八字合婚', '另一半', '對象', '交往'], go: { view: 'oracle', panel: 'match' } },
  // ── 我的
  { name: '本命星盤', where: '我的', keys: ['太陽星座', '上升星座', '月亮星座', '上升', '星盤', '本命盤', '相位', 'ar', '星空', '看天空'], go: { view: 'me', focus: 'me-natal' } },
  { name: '名單（生日）', where: '我的', keys: ['名單', '新增家人', '加人', '生日', '改生日', '修改生日', '出生地'], go: { view: 'me', focus: 'me-people' } },
  { name: '每個人的卡片', where: '我的・名單', keys: ['他的卡片', '她的卡片', '個人卡片', '喜好筆記', '喜好', '生日倒數', '農曆生日', '怎麼跟他說話', '怎麼說話', '說話方式', '優點', '什麼時候找他', '我是他的哪一種人'], go: { view: 'me', focus: 'me-people' } },
  { name: '顯示與動畫', where: '我的', keys: ['設定', '動畫', '字體', '字太小', '深色', '淺色', '主題', '顯示', '推算過程', '直接打開', '預設展開'], go: { view: 'me', focus: 'me-display' } },
  { name: '準度紀錄', where: '我的', keys: ['準不準', '準度', '準確', '昨天過得怎麼樣', '每日紀錄', '記錄', '過得順不順', '對照'], go: { view: 'me', focus: 'me-log' } },
  { name: '備份與隱私', where: '我的', keys: ['備份', '還原', '匯出', '匯入', '換手機', '隱私', '刪除資料'], go: { view: 'me', focus: 'me-backup' } },
];

// 全形半形、大小寫、空白和標點都不算；簡體字用函式庫輸出的那份對照轉成台灣用字
// （常用字大多有，例如「大运」；一字對多字的像「历」沒有，用簡體輸入法打不一定找得到）
const norm = (s) => tw(String(s || '').normalize('NFKC').toLowerCase()).replace(/[\s・、，,。.()（）「」：:]/g, '');
const INDEX = FEATURES.map((f, i) => ({ f, i, keys: [f.name, ...f.keys].map(norm).filter(Boolean) }));

/**
 * 找功能：完全一樣 > 開頭一樣 > 包含 > 打的字包含這個說法（「我的大運」「今年財運如何」也找得到）。
 * 最後一種用越長的說法越前面；同分照清單順序（同一個工具的總覽排在細項前面）。最多 max 筆。
 * @param {string} query 使用者打的字
 * @returns {Array<{name:string, where:string, keys:string[], go:object}>}
 */
export function findFeatures(query, max = 6) {
  const q = norm(query);
  if (!q) return [];
  const hits = [];
  for (const x of INDEX) {
    let best = 0;
    for (const k of x.keys) {
      const s = k === q ? 4 : k.startsWith(q) ? 3 : k.includes(q) ? 2 : k.length >= 2 && q.includes(k) ? 1 + k.length / 100 : 0;
      if (s > best) best = s;
    }
    if (best) hits.push({ f: x.f, s: best, i: x.i });
  }
  return hits.sort((a, b) => b.s - a.s || a.i - b.i).slice(0, max).map((x) => x.f);
}
