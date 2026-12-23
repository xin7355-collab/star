// 占星的一天怎麼講：verdict.js 的 skyDay 算出「今天月亮和你的本命金星成三分相」，這裡把它變成一句結論和一個做法。
// 看碰到的是本命盤的哪個點（金星管感情和花錢、水星管講話和文書……），順的角度講能做什麼，有壓力的角度講要防什麼。
// 只在占星有方向、或好壞都有的日子講（today-master.js）：一天常有十幾條小角度，沒有方向的日子挑一條出來講，就是硬湊。
// 用字照 docs/specs/teacher-voice.md（單元測試逐句檢查）；好壞照 skyDay，不在這裡判斷。

import { itemText } from './verdict-texts.js';

// 每個點管什麼（放在「為什麼」）
const ROLE = {
  Sun: '主自信和活力', Moon: '主心情', ASC: '主給人的印象', MC: '主工作的成果和名聲', Mercury: '主講話和文書',
  Venus: '主感情、人緣和花錢', Mars: '主衝勁和火氣', Jupiter: '主機會', Saturn: '主責任和壓力',
};
const ROLE_YOUNG = { MC: '主功課和表現', Venus: '主人緣和零用錢', Mercury: '主講話和學習' };

// [結論, 做法, 面向, 不適合推新的事時的做法]；面向：work 工作、love 感情與人際、care 要小心。
// 結論只講能做什麼、要防什麼，不講今天的精神、心情好不好：八字那幾點已經講做事省不省力、情緒穩不穩，兩家各講一次會變成
// 「精神好」配「易累」、「心情穩」配「情緒起伏」，同一張卡自己打架（60 天裡約一成的日子，tests/sky-day.test.js 守著）
const SAY = {
  work: {
    good: {
      Sun: ['有自信，宜露面', '想表現的事排今天。', 'work', '早就排定的報告、露面照做。'],
      Moon: ['和家人好說話', '想談的家事今天談。', 'love'],
      ASC: ['給人的印象好，宜出面', '見人、面談排今天。', 'love', '早就約好的人照見。'],
      MC: ['工作看得見成果', '報告、送件排今天。', 'work', '早就排定的報告、送件照走。'],
      Mercury: ['講話有條理，宜溝通', '要談的事今天談。', 'work', '該講的今天講清楚，決定隔天再下。'],
      Venus: ['人緣好，宜約會、聚會', '想約的人今天約。', 'love'],
      Mars: ['宜動手，拖著的事有進展', '挑一件最想做完的，今天做掉。', 'work'],
      Jupiter: ['有人幫忙，機會找上門', '有人找你合作，先聽完再決定。', 'work'],
      Saturn: ['穩紮穩打有成果', '難的、要耐心的事排今天。', 'work'],
    },
    bad: {
      Sun: ['防硬撐、防逞強', '事情少排一件，早點睡。', 'care'],
      Moon: ['防說話太衝', '說話前先停一下，累了先休息。', 'love'],
      ASC: ['防被誤會，話要講清楚', '重要的場合提早準備。', 'care'],
      MC: ['宜照規矩，不硬碰主管', '照流程走，該報告的先報告。', 'work'],
      Mercury: ['防講錯話、看錯字', '重要的訊息寫好再看一遍。', 'work'],
      Venus: ['防為小事賭氣、亂花錢', '感情的事放軟，想買的東西先等一天。', 'love'],
      Mars: ['防急躁、防碰撞', '開車、動刀具放慢，不跟人硬碰。', 'care'],
      Jupiter: ['防答應太多', '先看手上的事排不排得下，再點頭。', 'work'],
      Saturn: ['防急著求快', '一件一件來，先把基本的做好。', 'work'],
    },
  },
  // 孩子講功課、上台、同學；長輩講要辦的事、聚會、防跌倒。沒寫的照上班年紀講
  young: {
    good: {
      Sun: ['有自信，敢表現', '上台、比賽、表演排今天。', 'work', '早就排定的上台、比賽照走。'],
      Moon: ['和家人好說話', '想說的話今天跟家人說。', 'love'],
      ASC: ['給人的印象好', '認識新同學、參加活動排今天。', 'love', '和同學多打招呼。'],
      MC: ['努力看得見成果', '把準備好的作業、作品交出去。', 'work'],
      Mercury: ['講話有條理，宜發問', '不懂的今天問，報告今天練。', 'work'],
      Venus: ['人緣好，宜和朋友一起玩', '想約的同學今天約。', 'love'],
      Mars: ['宜動手做，練習有進展', '勞作、實驗、要練的動作排今天。', 'work'],
      Jupiter: ['有人幫忙，學得快', '想學的東西今天開口問。', 'work'],
      Saturn: ['有耐心，練習有成果', '難的題目、要練的才藝排今天。', 'work'],
    },
    bad: {
      Sun: ['防硬撐、防熬夜', '功課分段做，早點睡。', 'care'],
      Moon: ['防鬧脾氣', '累了先休息，有委屈跟家人說。', 'love'],
      ASC: ['防被誤會，話要講清楚', '有事好好說，早點休息。', 'care'],
      MC: ['宜照規矩，照老師的安排', '一步一步做，不會的先問。', 'work'],
      Mercury: ['防講錯話、看錯題目', '作業寫完再檢查一遍。', 'work'],
      Venus: ['防為小事賭氣', '先冷靜，和好的話當面說。', 'love'],
      Mars: ['防急躁、防碰撞', '上下學、運動放慢，不和人推擠。', 'care'],
      Jupiter: ['防答應太多', '先把功課做完，再約出去玩。', 'work'],
      Saturn: ['防心急、防跳著做', '一題一題來，先把基本的做好。', 'work'],
    },
  },
  old: {
    good: {
      Sun: ['有自信，說話有份量', '想做的事排今天。', 'work', '早就約好的事照走。'],
      ASC: ['給人的印象好，宜出門見人', '拜訪親友排今天。', 'love', '早就約好的人照見。'],
      MC: ['要辦的事看得見成果', '辦手續、交文件排今天。', 'work', '早就排定的手續照辦。'],
      Mercury: ['講話有條理，宜溝通', '要聯絡的人今天聯絡。', 'work'],
      Venus: ['人緣好，宜聚會', '想約的朋友今天約。', 'love'],
      Mars: ['宜動手，拖著的事有進展', '整理家裡、該修的東西排今天。', 'work'],
      Jupiter: ['有人幫忙，事情好辦', '別人要幫忙，先聽完再決定。', 'work'],
      Saturn: ['穩穩做有成果', '要耐心的事排今天。', 'work'],
    },
    bad: {
      Sun: ['防硬撐、防逞強', '事情少排一件，早點休息。', 'care'],
      ASC: ['防被誤會，話要講清楚', '外出的行程排鬆一點。', 'care'],
      MC: ['宜照規矩，手續別漏', '照流程走，缺什麼先問清楚。', 'work'],
      Mercury: ['防講錯話、看錯字', '文件請家人再看一遍。', 'work'],
      Venus: ['防為小事賭氣、亂花錢', '說話放軟，想買的東西先等一天。', 'love'],
      Mars: ['防急躁、防跌倒', '走路、上下樓梯、騎車放慢。', 'care'],
      Jupiter: ['防答應太多、防推銷', '要匯錢、簽名的事先問過家人。', 'care'],
      Saturn: ['防急著做完', '一件一件來，累了就休息。', 'work'],
    },
  },
};

/**
 * 占星這一家今天要講的重點：有方向時講份量最重的那一條；好壞都有時，順的、要小心的各講一條；沒有明顯的方向就不講。
 * 同一天太陽一好一壞都碰到同一個點時，好的那一條換下一個點講，不會一句「有自信」一句「防逞強」。
 * @param {object|undefined} side skyDay 的結果（items 已經照份量排好）
 * @param {{life?:string, push?:boolean, W?:string, except?:string[]}} o push：適合推新的事（today-master.js），不適合時換成照既定的事做；W：稱呼；
 *   except：好的那一條不講哪幾個點（八字今天講的是相反的話，例如沖日支那天的月亮）
 * @returns {{tone:'good'|'bad', topic:string, claim:string, because:string, so:string, second:true}[]}
 */
export function skyPoints(side, { life = 'work', push = false, W = '你', except = [] } = {}) {
  if (!side || (side.dir === 'flat' && !side.mixed)) return [];
  const words = SAY[life] || SAY.work;
  const role = life === 'young' ? { ...ROLE, ...ROLE_YOUNG } : ROLE;
  const bad = side.dir === 'good' ? null : side.items.find((x) => x.v < 0);
  const good = side.dir === 'bad' ? null : side.items.find((x) => x.v > 0 && !except.includes(x.point) && !(bad && bad.point === x.point));
  return [['good', good], ['bad', bad]].filter(([, x]) => x).map(([tone, x]) => {
    const [claim, so, topic, calm] = (words[tone] && words[tone][x.point]) || SAY.work[tone][x.point];
    return { tone, topic, claim, because: `今天${itemText(x, W)}，是${tone === 'good' ? '順的角度' : '有壓力的角度'}；這個點${role[x.point]}。`, so: push || !calm ? so : calm, second: true };
  });
}

/** 測試逐句檢查用字用的 */
export const SKY_SAY = SAY;
