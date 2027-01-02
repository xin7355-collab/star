// 「老師說這個月」「老師說今年」：把八字和紫微的一段時間合成一段白話，跟「老師說今天」（today-story.js）同一個寫法——
// 先一句總結，再三個面向（工作、財運、感情與人際）、要小心什麼、哪幾天（哪幾個月）最順。純函式（tests/span-story.test.js）。
//
// 順不順照 verdict-span.js 的答案，這裡只講是哪一方面、怎麼做。每個面向的方向和「命盤 → 交叉分析」同一條規則：
// 八字看這段時間的天干是哪一種十神（干支對這個人是助力或壓力就照那個，不明顯才看十神本身的性質）、有沒有沖合到日柱；
// 紫微看四化落在哪一宮（祿、權、科順，忌要小心）。兩家說的不一樣就兩邊都講，沒有訊號的面向寫「沒有明顯的好壞」。
// 以前時運只看太陽星座、照分數硬挑一個最強最弱：今年有 88% 的日子沒有明顯的差別也講成有（2026-12-22 重算）。

import { SHISHEN_YEAR } from './synthesis-texts.js';
import { gzTone } from './reading.js';
import { lead, areasOf } from './today-master.js';
import { pointsText, toneOfPoints, calmLine } from './today-story.js';
import { focusAreas, taisuiOf } from './warning-focus.js';
import { bestOf, worstOf, inOrder } from './levels.js';
import { gapSpan } from './data-gap.js';
import { withTot } from './age.js';

// 斷語。順的時候重點裡有要小心的用 guard 那句（「該防的防好」）：同一張卡不會一句叫人放手做、下一句叫人防破財
const HEAD = withTot({
  work: {
    順: '順，是出手的時候：想做的事放手做。',
    guard: '順，是出手的時候：該防的防好，其他放手做。',
    偏順: '偏順，照計畫走：大事穩穩推，不貪快。',
    calm: '沒有明顯的好壞：照自己的步調走，把基礎打好。',
    both: '好壞都有：順的事照做，沒把握的先緩。',
    偏守: '要守一點：手上的事先顧好，大決定多想一步。',
    守: '宜守不宜攻：大事多準備、多問人，時間和錢都留緩衝。',
  },
  tot: {
    順: '順：想去的地方、想教的新東西都排進來。',
    guard: '順：該留意的先留意，其他照計畫排。',
    偏順: '偏順：照平常的作息走，新的東西一樣一樣學。',
    calm: '沒有明顯的好壞：作息固定，照平常過。',
    both: '好壞都有：順的照做，沒把握的先緩。',
    偏守: '要守一點：作息正常，新的安排慢慢來。',
    守: '宜守：家人多陪、多照應，安全擺第一。',
  },
  young: {
    順: '順：比賽、才藝、交朋友都放手去試。',
    guard: '順：該留意的先留意，其他放手去試。',
    偏順: '偏順，照計畫走：一步一步學，不貪快。',
    calm: '沒有明顯的好壞：照平常的步調，把基本功練好。',
    both: '好壞都有：順的事照做，沒把握的先跟家人商量。',
    偏守: '要守一點：作息正常，新的安排慢慢來。',
    守: '宜守不宜攻：家人多陪、多照應，安全擺第一。',
  },
  old: {
    順: '順：想做的事、想去的地方都排進來。',
    guard: '順：該防的防好，想做的事放心去做。',
    偏順: '偏順：照自己的步調走，好事慢慢來。',
    calm: '沒有明顯的好壞：照平常的步調過，日子安穩。',
    both: '好壞都有：順的事照做，大筆的錢先和家人商量。',
    偏守: '要守一點：大決定先和家人商量，身體顧好。',
    守: '宜守不宜攻：大筆的錢先不動，身體擺第一。',
  },
});

// 八字：這段時間的天干是哪一種十神。面向（topic）和今天的老師卡同一套（today-master.js 的 DAY_SHISHEN）；
// good／bad 是干支幫得上忙或帶來壓力時的講法，info 是喜忌不明顯、十神本身也不分好壞時的講法。每一格是 [結論, 做法]
const SHISHEN_SAY = withTot({
  work: {
    正印: { topic: 'work', good: ['有貴人提拔，學什麼都快', '進修、考證照排進來，卡住就請教長輩、主管。'], bad: ['進修、考試要多花力氣', '別人幫得上的有限，自己按部就班準備。'] },
    偏印: { topic: 'work', good: ['靈感多，宜學新技術', '先學會再換跑道，不急著變現。'], bad: ['想得多、做得慢', '一次只學一樣，先動手做一小步。'], info: ['靈感多，收入慢一步才跟上', '先學會再換跑道。'] },
    正官: { topic: 'work', good: ['升遷、考試、正式職位有機會', '照規矩走、主動報名，成果整理好給主管看。'], bad: ['責任變多，升遷不一定跟著來', '規矩照走，別為了面子勉強自己。'] },
    七殺: { topic: 'work', good: ['壓力大，扛得住就往上升', '難的任務挑一件做出成績。'], bad: ['壓力大、別人的要求變多', '做得到的才答應，約定留文字紀錄；想換工作先找好下一份。'] },
    比肩: { topic: 'work', good: ['宜自己帶案子、獨當一面', '分工、分錢先講清楚，就放手做。'], bad: ['和同事各做各的，防搶資源', '合作先寫下來，合夥、借錢緩一緩。'], info: ['凡事想自己做主', '分工、分錢先講清楚。'] },
    正財: { topic: 'money', good: ['收入穩，努力有回報', '談加薪、存錢，做長期規劃。'], bad: ['收入要多花力氣，開銷也變多', '先存再花，大筆支出先做好規劃。'] },
    偏財: { topic: 'money', good: ['機會從人脈來，有意外之財', '多走動、多接觸，賺到的先存一半。'], bad: ['錢來得快、去得也快', '投機的金額設上限，不借錢、不作保。'], info: ['機會多，錢來得快也去得快', '賺到的先存一半，投機的金額設上限。'] },
    劫財: { topic: 'money', good: ['朋友、同事幫得上忙', '合作比單打獨鬥有利，錢的往來先講清楚。'], bad: ['防破財、防被借錢', '不借錢、不作保，投資先設停損。'] },
    食神: { topic: 'love', good: ['心情好、人緣好', '多參加聚會，想法和作品拿出來。'], bad: ['玩心重、花費變多', '聚會挑重要的去，正事先做完。'] },
    傷官: { topic: 'love', good: ['點子多、說話有魅力', '想法說出來，留三分餘地。'], bad: ['說話直，防和人起口角', '話說七分，批評的話隔天再說。'] },
  },
  // 學齡前（2027-01-02）：講給照顧的大人聽，做的人是大人。比肩講玩伴，所以放「相處」
  tot: {
    正印: { topic: 'work', good: ['長輩疼，學什麼都快', '多念故事，新的東西慢慢加。'], bad: ['學新東西要多花時間', '多示範幾次，不急著要孩子會。'] },
    偏印: { topic: 'work', good: ['好奇心強，學得快', '給孩子自己摸索的時間，大人在旁邊看著。'], bad: ['愛自己悶著玩', '多抱、多陪著說話，常帶出去走走。'], info: ['想像力多，不愛照著做', '積木、圖畫書擺出來，讓孩子自己選。'] },
    正官: { topic: 'work', good: ['規矩教得會', '吃飯、睡覺、收玩具的規矩現在立。'], bad: ['規矩一多就鬧', '先立一兩條，大人講法一致。'] },
    七殺: { topic: 'work', good: ['活動力大，進步也快', '比平常難一點的可以試，大人陪著。'], bad: ['累得快、定不下來', '行程別排滿，睡飽了再學。'] },
    比肩: { topic: 'love', good: ['和玩伴處得好', '多約同齡的孩子一起玩。'], bad: ['各有主見，防搶玩具', '玩具多準備幾樣，輪流玩。'], info: ['凡事想自己來', '會做的讓孩子自己試，大人等一下再幫忙。'] },
    正財: { topic: 'work', good: ['作息穩，學得扎實', '每天固定時間念故事、玩同一套遊戲。'], bad: ['進步慢，不用急', '一次學一樣，不跟別人比。'] },
    偏財: { topic: 'love', good: ['人緣好、玩伴多', '多帶去公園、親友家走走。'], bad: ['什麼都想要', '玩具一次拿一兩樣，玩膩了再換。'], info: ['新鮮事多', '多帶出去看看，一次去一個地方就好。'] },
    劫財: { topic: 'love', good: ['和兄弟姊妹、玩伴處得好', '一起玩、一起收玩具。'], bad: ['愛爭寵，防搶東西', '輪流玩，大人留一段單獨陪的時間。'] },
    食神: { topic: 'love', good: ['心情好，人見人愛', '唱歌、跳舞、塗鴉多陪著玩。'], bad: ['愛玩、不肯睡', '先講好玩到幾點，睡前收心。'] },
    傷官: { topic: 'love', good: ['愛表現，點子多', '唱唱跳跳給家人看，做到就誇。'], bad: ['愛唱反調、鬧脾氣', '先抱一抱，等安靜下來再說道理。'] },
  },
  // 孩子的財星、劫財講功課和人緣，不講錢；長輩不講升遷、換工作
  young: {
    正印: { topic: 'work', good: ['老師、長輩肯教，考試順', '不懂的直接問，檢定、比賽排進來。'], bad: ['讀書要多花力氣', '每天複習一點，自己動手做。'] },
    偏印: { topic: 'work', good: ['愛鑽研，學新東西快', '挑一個有興趣的題目做到完。'], bad: ['想太多、提不起勁', '多運動、多曬太陽，心事跟家人說。'], info: ['想得多，成績慢一步才看得到', '挑一個題目做到完。'] },
    正官: { topic: 'work', good: ['表現被肯定', '考試、比賽、選幹部主動報名。'], bad: ['規矩和要求變多', '按部就班，別為了面子勉強自己。'] },
    七殺: { topic: 'work', good: ['功課變重，撐過去就上一層', '難的科目找人陪著練。'], bad: ['功課和要求變重', '一次做一樣，壓力大跟家人說。'] },
    比肩: { topic: 'work', good: ['有主見，自己排進度最有效', '分工先講好，答應的事做到完。'], bad: ['各有主見，防和同學互不相讓', '分工、借東西先講清楚。'], info: ['凡事想自己做主', '功課的進度自己排，家人在旁邊看著。'] },
    正財: { topic: 'work', good: ['踏實，努力看得到成果', '照進度一步步來，基本功練穩。'], bad: ['進步慢，要多練', '照進度來，不跟別人比。'] },
    偏財: { topic: 'love', good: ['活動多、玩伴多', '和同學、朋友多玩在一起。'], bad: ['什麼都想試，防三分鐘熱度', '挑一兩樣專心學，零用錢有計畫地花。'], info: ['新鮮事多', '挑一兩樣專心學。'] },
    劫財: { topic: 'love', good: ['同學、朋友互相幫忙', '一起讀書、一起練習。'], bad: ['愛比較，防和同學搶東西', '東西收好，想買的先等一週。'] },
    食神: { topic: 'love', good: ['心情好、大家都喜歡', '畫畫、唱歌、表演拿出來。'], bad: ['玩心重，功課會拖', '功課先做完再玩，早點睡。'] },
    傷官: { topic: 'love', good: ['點子多，上台、表達都好', '創作、比賽排進來。'], bad: ['說話直，防和老師、同學頂嘴', '生氣時先停十秒再開口。'] },
  },
  old: {
    正印: { topic: 'work', good: ['有人照顧、有人幫忙', '想學的東西去報名，身心都照顧好。'], bad: ['別人幫得上的少，自己多費心', '做得來的自己做，做不來的早點開口。'] },
    偏印: { topic: 'work', good: ['想法多，宜學新東西、讀書', '樂齡、社區的課去報名。'], bad: ['想太多、心裡悶', '多出門走走，和家人多聊聊。'], info: ['想靜下來', '讀書、靜心，也和家人多聊聊。'] },
    正官: { topic: 'work', good: ['受人敬重，說話有份量', '家裡、社區的事可以出面。'], bad: ['要扛的事變多', '量力而為，別為了面子勉強自己。'] },
    七殺: { topic: 'work', good: ['事情多，但扛得住', '該出面的出面，跑腿交給年輕人。'], bad: ['要處理的事變多', '不要什麼都自己扛，累了就休息。'] },
    比肩: { topic: 'work', good: ['照自己的步調，做什麼都自在', '時間和興趣自己安排。'], bad: ['親友各有主見，防互不相讓', '借錢、作保的事先推掉。'], info: ['凡事想照自己的步調', '親友之間的錢先講清楚。'] },
    正財: { topic: 'money', good: ['積蓄穩，用錢有分寸', '整理存款和保單，照計畫花用。'], bad: ['開銷和人情往來變多', '照計畫花用，大筆支出先和家人商量。'] },
    偏財: { topic: 'money', good: ['人緣好，有意外之財', '當作額外的福氣，先存起來。'], bad: ['錢來得快、去得也快', '不熟的投資、借貸不碰。'], info: ['活動多，開銷也多', '意外之財先存起來。'] },
    劫財: { topic: 'money', good: ['親友之間互相幫忙', '大筆的錢先和家人商量。'], bad: ['防被借錢、被推銷', '不借錢、不作保，叫人匯錢的電話先掛掉。'] },
    食神: { topic: 'love', good: ['心情好、日子輕鬆', '出門走走，和家人朋友聚聚。'], bad: ['吃喝玩樂的錢變多', '量入為出，飲食清淡一點。'] },
    傷官: { topic: 'love', good: ['想法多，做什麼都有趣', '想做的事去做，作品拿給家人看。'], bad: ['說話直，防和家人口角', '話說七分，簽名、蓋章前再看一遍。'] },
  },
});

// 紫微：四化落在哪一宮。官祿、財帛、夫妻、兄弟和僕役對到三個面向；命宮是這個人自己；
// 其他宮只有化忌才講（放「要小心」），順的那幾宮留在推算過程。孩子的夫妻宮講的是長大以後的感情，不講
const FRIENDS = { topic: 'love', good: ['朋友幫得上忙', '多出去交流，貴人在聚會裡。'], bad: ['防朋友、同事之間的是非', '合作、分帳先講清楚，不替別人擔保。'] };
const FRIENDS_YOUNG = { topic: 'love', good: ['同學、朋友處得好', '多參加社團、營隊。'], bad: ['防和同學鬧彆扭', '分組、借東西先講清楚，吵架當天講開。'] };
const FRIENDS_TOT = { topic: 'love', good: ['玩伴緣好', '多約同齡的孩子一起玩。'], bad: ['玩在一起容易打鬧', '輪流玩，大人在旁邊看著。'] };
const FRIENDS_OLD = { topic: 'love', good: ['親友幫得上忙', '多和老朋友聚聚。'], bad: ['防親友之間的是非', '錢的往來先講清楚，不替別人作保。'] };
const PALACE_SAY = withTot({
  work: {
    命宮: { topic: 'work', good: ['努力有收穫，想做的做得成', '想做的事主動爭取。'], bad: ['事情多波折，要多花心力', '重要的決定多確認一次，時程留緩衝。'] },
    官祿: { topic: 'work', good: ['工作順手', '主動爭取升遷、新專案，把作品拿出來。'], bad: ['工作多波折', '重要的工作留紀錄、多確認一次；和主管的約定寫成文字。'] },
    財帛: { topic: 'money', good: ['進帳順', '談加薪、整理理財計畫，以固定的收入為主。'], bad: ['錢要守', '不借錢、不作保；大筆支出先等一週再決定。'] },
    夫妻: { topic: 'love', good: ['感情順', '單身多參加聚會，有伴的談談未來。'], bad: ['感情要多溝通', '把期待說出口，不讓對方猜；吵架不過夜。'] },
    兄弟: FRIENDS, 僕役: FRIENDS,
    疾厄: { bad: ['身體要顧', '作息固定下來，小毛病早點看醫生。'] },
    遷移: { bad: ['出門在外多波折', '行程多留時間，提早出門。'] },
    田宅: { bad: ['家裡、房子的事多', '搬家、裝修、買房多比較，合約看清楚。'] },
    福德: { bad: ['心裡悶、想得多', '每天留時間放鬆，睡眠顧好。'] },
    子女: { bad: ['防和孩子、晚輩起摩擦', '多聽、少下指令，出問題一起想辦法。'] },
    父母: { bad: ['長輩、文件的事要留心', '長輩多聯絡，簽名、送件前再看一遍。'] },
  },
  tot: {
    命宮: { topic: 'work', good: ['學什麼都有收穫', '新的東西多讓孩子試。'], bad: ['事情多波折，要多陪', '行程別排太滿，大人多留意。'] },
    官祿: { topic: 'work', good: ['學新東西有進展', '想教的排進來，做到就誇。'], bad: ['學東西多波折', '學不會先放著，過一陣子再試。'] },
    財帛: { bad: ['東西容易弄丟', '外出的東西列清單，壓歲錢爸媽先存好。'] },
    夫妻: {},
    兄弟: FRIENDS_TOT, 僕役: FRIENDS_TOT,
    疾厄: { bad: ['身體要顧', '作息固定、勤洗手，不舒服就看醫生。'] },
    遷移: { bad: ['出門要多留意', '過馬路抱好、牽好，坐車坐安全座椅。'] },
    田宅: { bad: ['家裡的變動多', '搬家、整修時，孩子常用的東西留在身邊。'] },
    福德: { bad: ['睡不安穩、愛黏人', '睡前的步驟固定，關燈前抱一抱。'] },
    子女: { bad: ['防和更小的孩子搶東西', '玩具分好，大人在旁邊看著。'] },
    父母: { bad: ['大人之間的規矩要講一致', '爸媽、長輩先講好，換人照顧時寫下來。'] },
  },
  young: {
    命宮: { topic: 'work', good: ['學什麼都有收穫', '想學的、想比賽的主動報名。'], bad: ['事情多波折，要多花力氣', '別排太滿，有事先跟家人說。'] },
    官祿: { topic: 'work', good: ['課業有表現的機會', '比賽、選幹部、上台報告主動爭取。'], bad: ['功課多波折', '功課、考卷多檢查一次，和老師約定的事記下來。'] },
    財帛: { bad: ['零用錢要有計畫', '壓歲錢先存一部分，不跟同學借錢。'] },
    夫妻: {},
    兄弟: FRIENDS_YOUNG, 僕役: FRIENDS_YOUNG,
    疾厄: { bad: ['身體要顧', '早睡、多喝水，不舒服先跟家人說。'] },
    遷移: { bad: ['出門要多留意', '上下學、過馬路小心，出門有大人陪。'] },
    田宅: { bad: ['家裡的變動多', '搬家、整修先說清楚，給時間適應。'] },
    子女: { bad: ['防和弟妹、學弟妹起摩擦', '一起玩之前先講好規則。'] },
    父母: { bad: ['防和爸媽、老師起口角', '有話好好說，該交的文件早一天準備。'] },
  },
  old: {
    命宮: { topic: 'work', good: ['想做的事做得成', '把想做的事排進來。'], bad: ['事情多波折，要多花心力', '不急著做決定，多和家人商量。'] },
    官祿: { topic: 'work', good: ['手上的事順', '社團、社區、家族的事可以出面張羅。'], bad: ['手上的事多波折', '答應的事寫下來、多確認一次。'] },
    財帛: { topic: 'money', good: ['手頭寬裕', '整理存款和保單，錢放在穩當的地方。'], bad: ['錢要守', '不借錢、不作保；叫人轉帳的電話先掛掉、問過家人。'] },
    夫妻: { topic: 'love', good: ['感情順', '有伴的一起出門走走，一個人的多參加聚會。'], bad: ['和另一半要多溝通', '把期待說出口，大決定多談幾次。'] },
    兄弟: FRIENDS_OLD, 僕役: FRIENDS_OLD,
    遷移: { bad: ['出門要多留意', '走路、上下樓梯放慢，行程排寬鬆。'] },
    田宅: { bad: ['家裡、房子的事多', '搬家、整修多比較，合約請家人陪著看。'] },
    子女: { bad: ['防和子女、晚輩起摩擦', '多聽、少下指令，有話好好說。'] },
    父母: { bad: ['文件的事要留心', '簽名、蓋章前請家人陪著看。'] },
  },
});

// 配偶星走到的那段時間（傳統說法：男命看財星、女命看官殺），感情的事比較多，順不順跟著那個十神。交叉分析也這樣算；
// 這裡漏了的話，同一個月一頁說「感情順」、另一頁說感情要小心。孩子不講
const SPOUSE_STAR = { 男: ['正財', '偏財'], 女: ['正官', '七殺'] };
const SPOUSE_SAY = {
  work: { good: ['感情的事有進展', '單身多認識人，有伴的把以後的打算談清楚。'], bad: ['感情有考驗', '有話當面講，不冷戰、不翻舊帳。'] },
  old: { good: ['和身邊的人處得順', '有伴的一起出門走走，一個人的多和老朋友聚聚。'], bad: ['和身邊的人要多體諒', '有話好好說，大決定多談幾次。'] },
};

// 沖合到日柱（自己和另一半的位置）、這個月沖生肖：有計分、會影響順不順的才講
const ZHI_SAY = withTot({
  work: { 沖日支: ['防和另一半、家人起摩擦', '有事先冷靜再談，重要的話當面講清楚。'], 合日支: ['人緣好，談事、合作都順', '想約的人、想談的合作排進來。'], 沖生肖: ['家裡、長輩的事有變動', '多聯絡家人，搬家、裝修先評估好再動。'] },
  tot: { 沖日支: ['心情起伏大、特別黏人', '多抱、多陪，作息照平常。'], 合日支: ['和家人、玩伴處得順', '多帶出去走走，約玩伴一起玩。'], 沖生肖: ['家裡有變動', '照顧的人和作息先固定，家人多陪伴。'] },
  young: { 沖日支: ['心情起伏大', '累了先休息，有心事跟家人說。'], 合日支: ['和同學處得順', '約同學一起讀書、一起玩。'], 沖生肖: ['家裡有變動', '先說清楚，給時間適應，家人多陪伴。'] },
  old: { 沖日支: ['防和另一半、家人起摩擦', '有事先冷靜再談，重要的話當面講清楚。'], 合日支: ['人緣好，和家人朋友處得順', '約朋友、家人聚聚。'], 沖生肖: ['家裡的事有變動', '家人多聯絡，搬家、整修先評估好再動。'] },
});

const say = (table, life, key) => (table[life] && table[life][key]) || table.work[key];

/** 八字的重點：這段時間的十神（配偶星再講感情）＋沖合到日柱（一個月再看沖生肖）。方向和交叉分析同一條規則 */
function baziPoints({ shishen, tone, warnings = [] }, type, life, gender) {
  const points = [];
  const t = gzTone(tone);
  const nature = SHISHEN_YEAR[shishen].nature;
  const dir = t === 'good' || t === 'bad' ? t : nature === 'focus' ? 'info' : nature;
  const s = say(SHISHEN_SAY, life, shishen);
  points.push({ tone: dir, topic: s.topic, claim: s[dir][0], so: s[dir][1] });
  const spouse = (SPOUSE_STAR[gender] || []).includes(shishen) && SPOUSE_SAY[life] && SPOUSE_SAY[life][dir];
  if (spouse) points.push({ tone: dir, topic: 'love', claim: spouse[0], so: spouse[1] });
  const has = (pillar, kind) => warnings.some((w) => w.score && w.pillar === pillar && w.trigger.type === kind);
  const add = (key, tone2, topic) => { const [claim, so] = say(ZHI_SAY, life, key); points.push({ tone: tone2, topic, claim, so }); };
  if (has('日柱', '六沖')) add('沖日支', 'bad', 'love');
  if (has('日柱', '六合')) add('合日支', 'good', 'love');
  // 一年的沖生肖就是沖太歲，下面「要小心」第一句講
  if (type === 'month' && has('生肖', '六沖')) add('沖生肖', 'bad', 'care');
  return points;
}

/**
 * 紫微的重點：四化各落在哪一宮。化忌先講（要防的不能漏），同一宮祿、權、科只講一次。
 * 命宮只講化祿和化忌：順不順只看這兩化（verdict-span.js），化權、化科進命宮也寫「做事順手」會和「要守一點」打架
 */
function ziweiPoints(reading, life) {
  const out = [];
  for (const m of [...reading.mutagens].reverse()) {
    if (m.palace === '命宮' && (m.mutagen === '化權' || m.mutagen === '化科')) continue;
    const dir = m.mutagen === '化忌' ? 'bad' : 'good';
    const s = say(PALACE_SAY, life, m.palace);
    if (!s || !s[dir] || out.some((p) => p.claim === s[dir][0])) continue;
    out.push({ tone: dir, topic: s.topic && (dir === 'good' || m.palace !== '命宮') ? s.topic : 'care', claim: s[dir][0], so: s[dir][1], second: true });
  }
  return out;
}

/** 同一個面向：八字講過好的，紫微有要小心的就先接那一條，兩邊的話才都講得到 */
const facing = (list) => {
  const own = list.filter((p) => !p.second);
  const other = list.filter((p) => p.second);
  if (own.length && other.length > 1) other.sort((a, b) => (a.tone === own[0].tone) - (b.tone === own[0].tone));
  return [...own, ...other];
};

/**
 * 今年要小心：犯太歲先講，再講最要注意的兩件事（身體、出門、錢……），做法照第一件。
 * 使用者 2026-12-08 要「說詞確定一點，例如今年開車要注意」，所以神煞（只提醒、不算好壞）在今年也列；一個月只講算得出好壞的
 */
function yearCare(warnings, when, life) {
  const areas = focusAreas(warnings, 'year', life).slice(0, 2);
  const sui = taisuiOf(warnings);
  if (!areas.length) return sui.length ? `${when}${sui.join('、')}，重要的決定多準備。` : '';
  return `${when}${sui.length ? `${sui.join('、')}，` : ''}最要注意${areas.map((a) => a.label).join('、')}。${areas[0].advice}`;
}

const WEEK = '日一二三四五六';
const dayText = ({ y, m, d }) => `${m}/${d}（${WEEK[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}）`;
const rangeText = (x) => `${x.start.m}/${x.start.d}–${x.end.m}/${x.end.d}`;
// 孩子沒有「重大決定」，長輩的大事多半是錢和出遠門：做什麼照年紀講，挑哪幾天不變
const SO = withTot({
  month: {
    work: ['重要的事排這幾天', '不做重大決定'], tot: ['出遊、學新東西排這幾天', '行程排鬆一點'], young: ['比賽、出遊排這幾天', '行程排鬆一點'], old: ['要辦的事排這幾天', '大筆的錢先不動'],
  },
  year: {
    work: ['想做的事排這段時間', '大決定避開'], tot: ['出遊、學新東西排這段時間', '搬家、換人照顧這類大變動避開'], young: ['比賽、學新東西排這段時間', '轉學、搬家這類大變動避開'], old: ['出遊、要辦的大事排這段時間', '大決定避開'],
  },
});
/**
 * 時機：剩下的日子（一個月）、剩下的月份（一年）裡最順、最要守的各兩個。
 * @param {{level:string, score:number, date?:object, start?:object, end?:object}[]} list 每一天的 verdictOfDay，或每個月的 monthsAhead
 */
function timing(list, type, life) {
  const label = type === 'month' ? (x) => dayText(x.date) : rangeText;
  const pick = (f) => inOrder(f(list, 2), list).map(label).join('、');
  const [good, bad] = [pick(bestOf), pick(worstOf)];
  const [go, hold] = SO[type][life];
  const gap = type === 'month' ? '' : ' '; // 月份寫「2/4–3/5」，數字結尾接中文前空一格
  const text = [good && `${good}${gap}最順，${go}`, bad && `${bad}${gap}要守，${hold}`].filter(Boolean).join('；');
  return text ? { k: '時機', tone: 'info', text: `${type === 'year' ? '國曆 ' : ''}${text}。` } : null;
}

/**
 * @param {{type:'month'|'year', verdict:object, bazi:{shishen:string, tone:object|null, warnings:object[]}, name?:string, life?:string, gender?:string,
 *   when?:string, list?:object[], noHour?:boolean}} o
 *   verdict：verdictOfMonth／verdictOfYear；bazi：這段時間的天干十神、干支喜忌、預警；life：這一年的年紀段；when：這一段怎麼稱呼
 *   （看別的月份、別的年份寫「2 月」「這一年」，寫「這個月」「今年」會看成現在）；list：剩下的日子或月份，挑時機用；gender：看配偶星要用；
 *   noHour、沒有 gender：排不出紫微，下面講一行
 * @returns {{lead:string, paras:{k:string, tone:string, text:string}[], gap:string}} 和 todayStory 同一個樣子，畫面、朗讀共用
 */
export function spanStory({ type, verdict, bazi, name = '你', life = 'work', when = type === 'month' ? '這個月' : '今年', list = [], gender = '', noHour = false }) {
  const areas = areasOf(life);
  const zw = verdict.sides.find((s) => s.system === '紫微');
  const pts = [...baziPoints(bazi, type, life, gender), ...(zw ? ziweiPoints(zw.reading, life) : [])];
  const topics = ['work', 'money', 'love'].filter((t) => areas[t]);
  const paras = [];
  const calm = [];
  for (const topic of topics) {
    const mine = facing(pts.filter((p) => p.topic === topic));
    if (mine.length) paras.push({ k: areas[topic], tone: toneOfPoints(mine), text: pointsText(mine) });
    else calm.push(areas[topic]);
  }
  paras.push(calmLine(calm, topics.length));
  const care = pts.filter((p) => p.topic === 'care');
  const text = `${type === 'year' ? yearCare(bazi.warnings, when, life) : ''}${care.length ? pointsText(care) : ''}`;
  if (text) paras.push({ k: '要小心', tone: 'bad', text });
  paras.push(timing(list, type, life));
  const { level, flat } = verdict;
  const bad = !!text || pts.some((p) => p.tone === 'bad');
  const head = level === '平' ? (flat === 'calm' ? 'calm' : 'both') : level === '順' && bad ? 'guard' : level;
  const who = lead(name);
  return {
    lead: `${who}${who && /^\d/.test(when) ? ' ' : ''}${when}${HEAD[life][head]}`,
    paras: paras.filter(Boolean),
    gap: gapSpan({ noHour, noGender: !gender }),
  };
}
