// 我需要的人（2026-12-15 使用者：「我人生中需要哪些人？」）：從八字看一個人需要哪五種人、各對他多重要、
// 名單上誰是哪一種、這十年和下個十年哪一種人緣分多、卡關時先找誰。
//
// ・五種人照十神分（台灣常見的人事看法）：生日主的印、和日主同五行的比劫、日主生的食傷、日主剋的財、剋日主的官殺。
// ・重不重要照喜用、不照數量（和八字卡、貴人專題同一套，people-texts.js 開頭有王小明的例子）：
//   第一喜用那一類「最需要」、第二喜用「也需要」、忌神那幾類「適量就好」、其他「平常」。
// ・名單上誰是哪一種：對方的日主五行對我是哪一類（他的日主生我＝印…）。只加好的記號：天乙貴人生肖（日干、年干都查，
//   和貴人專題同一張表）、生肖六合／半合／拱合。不給人貼負面標籤：適量就好的那幾類只講類別、不列名字（使用者 12/15 規格）。
// ・人生階段看大運天干的十神（和八字卡「接下來十年的主題」同一個取法），大運歲數照傳統標虛歲。
// ・五種人對生活領域、卡關先找誰是 App 整理的對照（PEOPLE_DOMAINS），畫面要標明；老師卡只講命理依據。

import { roleOf, ROLE_TOO_MUCH } from './master-texts.js';
import { TIANYI, branchRelations } from './bazi.js';
import { ZHI, SHENGXIAO } from './calendar.js';
import { SHISHEN_GROUPS } from './reading-texts.js';
import { dominantShishen } from './reading.js';
import { ROLE_PEOPLE, ROLE_NAME, ROLE_BRIEF, ROLE_GIVE, ENOUGH_PEOPLE, NEED_CLOSING, PEOPLE_DOMAINS, STAGE_TEXT, QUICK_TIP, LEVEL_TEXT, say, lifeAt } from './people-texts.js';

/** 五種人的固定順序（重要度一樣時照這個排） */
export const PEOPLE_ROLES = ['印', '比劫', '食傷', '財', '官殺'];
const RANK = { need: 0, also: 1, normal: 2, enough: 3 };
const HE = ['六合', '半合', '拱合'];
const WX5 = ['木', '火', '土', '金', '水'];
const groupOf = (ss) => Object.keys(SHISHEN_GROUPS).find((g) => SHISHEN_GROUPS[g].members.includes(ss));

/** 六十歲以上不叫人跑客戶、跟主管要目標（people-texts.js 的 lifeAt：和貴人專題、綜合解讀同一條線） */
export const lifeOf = (bazi, year) => lifeAt(bazi.birthYear, year);

/** 一個人的八字裡，比對時要用的欄位（生肖用民俗的農曆年，和家人關係、太歲同一個） */
export function personOf(bazi) {
  return {
    dm: bazi.dayMaster.wx,
    dayGan: bazi.pillars[2].gan,
    yearGan: bazi.pillars[0].gan,
    zodiacZhi: ZHI[bazi.zodiac.index],
    animal: SHENGXIAO[bazi.zodiac.index],
  };
}

/** 五種人各對這個人多重要（need／also／normal／enough） */
export function needLevels(dm, ys) {
  const lv = Object.fromEntries(PEOPLE_ROLES.map((r) => [r, 'normal']));
  for (const wx of ys.avoid) lv[roleOf(dm, wx)] = 'enough';
  lv[roleOf(dm, ys.secondary)] = 'also';
  lv[roleOf(dm, ys.primary)] = 'need';
  return lv;
}

/** 這一類人對這個日主是哪個五行（推算過程的對照表、忌神那一點用） */
export const roleWx = (dm, role) => WX5.find((x) => roleOf(dm, x) === role);

/** 依重要度排五種人（最需要的在前；同一級照 PEOPLE_ROLES） */
export const byLevel = (levels) => [...PEOPLE_ROLES].sort((a, b) => RANK[levels[a]] - RANK[levels[b]]);

/** 天乙貴人在哪幾個地支、是哪幾個生肖（日干、年干都查） */
export function tianyiOf(me) {
  const zhis = [...new Set([...TIANYI[me.dayGan], ...TIANYI[me.yearGan]])];
  return { zhis, animals: zhis.map((z) => SHENGXIAO[ZHI.indexOf(z)]) };
}

/**
 * 名單上的一個人對「我」是哪一種人。只標好的記號：tianyi（他的生肖是我的天乙貴人）、he（生肖六合、半合或拱合）。
 * 相沖、相刑這些不標：這一頁講的是需要誰，不是挑誰的毛病
 */
export function matchPerson(me, other, levels, tianyi = tianyiOf(me)) {
  const role = roleOf(me.dm, other.dm);
  const he = branchRelations(me.zodiacZhi, other.zodiacZhi).find((r) => HE.includes(r)) || null;
  return { role, level: levels[role], tianyi: tianyi.zhis.includes(other.zodiacZhi), he };
}

/**
 * 剛認識的人（#288，只輸入生日、不存名單）：和名單比對同一套（matchPerson），多帶對方的生肖和「晚上 11 點」那一個鐘頭。
 * late：沒填出生時間時，另外照晚上 11 點排的對方（personOf）；子時換日的派別把這個鐘頭算成隔天，天生的五行可能換一類，
 * 換了才回傳（使用者 12/15 規格「會因時辰改變的地方要註明」）。晚子時不換日的派別排出來是同一天，自然不會註明。
 */
export function quickLook(me, levels, other, { tianyi = tianyiOf(me), late = null } = {}) {
  const r = matchPerson(me, other, levels, tianyi);
  const role = late ? roleOf(me.dm, late.dm) : null;
  return { ...r, animal: other.animal, late: role && role !== r.role ? { role, level: levels[role] } : null };
}

/**
 * 剛認識的人的白話：對方是哪一種人、幫得上哪些事、好記號、怎麼來往。P 是看的那個人的代名詞（你／他／她）。
 * 適量就好那一類不給等級、只說照平常來往：講的是眼前這個人，標「適量就好」等於替他貼標籤（使用者 12/15 規格）
 */
export function quickText(q, { pron = '你' } = {}) {
  const P = pron;
  const enough = q.level === 'enough';
  return {
    title: `對方是「${say(ROLE_NAME, q.role, P)}」`,
    badge: enough ? null : LEVEL_TEXT[q.level],
    animal: `屬${q.animal}`,
    marks: [q.tianyi ? ['貴人生肖', 'good'] : null, q.he ? [`生肖${q.he}`, 'alt'] : null].filter(Boolean),
    domains: domainsOf(q.role),
    tip: enough ? '照平常來往就好。' : say(QUICK_TIP, q.role, P),
    late: q.late ? `晚上 11 點以後出生的話，是「${say(ROLE_NAME, q.late.role, P)}」：問到出生時間再查一次。` : null,
  };
}

/**
 * 人生階段：現在這步大運和下一步（還沒起運的小孩：第一步和第二步）。沒選性別排不出大運時回傳 null；
 * 大運都走完了（超過九十多歲）回傳空陣列。
 */
export function lifeStages(bazi, levels, year) {
  const list = bazi.yun ? bazi.yun.list : [];
  if (!list.length) return null;
  let i = list.findIndex((d) => year >= d.startYear && year <= d.endYear);
  const first = i < 0 && year < list[0].startYear;
  if (first) i = 0;
  if (i < 0) return [];
  // 大運天干兩兩同五行（丙丁、庚辛…），相鄰兩步常是同一類人：合成一段（最多二十年），第二段寫下一次換類的時候。
  // 以前固定列兩步，大約一半的人會看到「這十年」「下個十年」同一句講兩遍，也看不到之後換成哪一類（12/15 E2E 看阿姨的盤時發現）
  const out = [];
  for (let k = i; k < list.length; k++) {
    const d = list[k];
    const role = groupOf(d.shishen);
    const last = out[out.length - 1];
    if (last && last.role === role) {
      Object.assign(last, { endYear: d.endYear, endAge: d.endAge, decades: last.decades + 1 });
      last.parts.push({ ganzhi: d.ganzhi, shishen: d.shishen });
      continue;
    }
    if (out.length === 2) break;
    out.push({
      when: out.length ? 'next' : first ? 'first' : 'now', startYear: d.startYear, endYear: d.endYear, startAge: d.startAge, endAge: d.endAge,
      role, level: levels[role], decades: 1, parts: [{ ganzhi: d.ganzhi, shishen: d.shishen }],
    });
  }
  return out;
}

/** 人生階段那一段的白話：這十年哪種人緣分多、對他多重要、怎麼做 */
export function stageText(st, levels, { name = '你', life = 'work' } = {}) {
  const need = byLevel(levels)[0];
  return `${ROLE_BRIEF[st.role][life]}緣分多，${say(STAGE_TEXT, st.level, name, ROLE_BRIEF[need][life], st.role, life)}`;
}

/** 卡關時先找誰：這個領域相關的幾類裡，對這個人最重要的那一類（一樣重要時照領域裡的順序） */
export function stuckPick(domainId, levels) {
  const d = PEOPLE_DOMAINS.find((x) => x.id === domainId) || PEOPLE_DOMAINS[0];
  const best = [...d.roles].sort((a, b) => RANK[levels[a.role]] - RANK[levels[b.role]])[0];
  return { domain: d, role: best.role, level: levels[best.role], help: best.help };
}

/** 這一類人幫得上哪些生活領域（App 整理） */
export const domainsOf = (role) => PEOPLE_DOMAINS.filter((d) => d.roles.some((x) => x.role === role)).map((d) => d.label);

/** 五種人卡片的資料：依重要度排，附名字、幫得上的領域、名單上沒有時去哪找 */
export function roleCards(levels, { name = '你', pron = '你', life = 'work' } = {}) {
  return byLevel(levels).map((role) => ({
    role,
    level: levels[role],
    title: say(ROLE_NAME, role, pron),
    domains: domainsOf(role),
    find: say(ROLE_PEOPLE[role].find, life, name),
  }));
}

// 忌神為什麼是「適量就好」：照身強弱講，不能一律說「已經夠多」（身弱的人忌官殺，是因為官殺剋身）
function enoughWhy(strength, role, W) {
  if (strength === '身強') return `${W}本身已經夠旺，這一類再多就過頭`;
  if (strength === '身弱') return role === '官殺' ? `這一類會壓著${W}` : `這一類會耗${W}的力`;
  return '這一類在命盤裡已經最多，再多就失衡';
}

/**
 * 「我需要的人」的老師卡：斷語排出最需要、也需要、適量就好；重點講每一類替他做什麼（命理依據放在為什麼）。
 * @param {{name?:string, year:number}} o name：稱呼（看自己是「你」，看家人是名字）
 */
export function peopleMaster(bazi, ys, { name = '你', year } = {}) {
  const W = name;
  const dm = bazi.dayMaster.wx;
  const levels = needLevels(dm, ys);
  const need = roleOf(dm, ys.primary);
  const also = roleOf(dm, ys.secondary);
  const enough = PEOPLE_ROLES.filter((r) => levels[r] === 'enough');
  const life = lifeOf(bazi, year);
  const g = dominantShishen(bazi).score;
  const brief = (r) => ROLE_BRIEF[r][life];
  // 命盤裡這一類少，這種人不會自己上門；多，身邊本來就有（和貴人專題同一個門檻）
  const few = (r) => (g[r] < 1.5 ? `；這一類在命盤裡${g[r] ? `只有 ${g[r]}` : '沒有'}，這種人不會自己上門，要主動去找` : `；這一類在命盤裡有 ${g[r]}，身邊本來就有這種人`);
  const alt = ys.borderline && ys.alt ? roleOf(dm, ys.alt.primary) : null;
  const altText = alt && alt !== need ? `${W}的強弱在分界附近，看成${ys.alt.strength}時最需要「${ys.alt.primary}」，就換成${brief(alt)}。` : '';
  const points = [
    {
      tone: 'good',
      top: true,
      claim: say(ROLE_GIVE[need], life, W),
      because: `${W}的喜用（對${W}最有幫助的五行）是「${ys.primary}」，${ys.primary}對日主${dm}來說是${ROLE_PEOPLE[need].star}${few(need)}。${altText}`,
      so: say(ROLE_PEOPLE[need].close, life, W),
    },
    {
      tone: 'good',
      claim: say(ROLE_GIVE[also], life, W),
      because: `第二個喜用是「${ys.secondary}」，${ys.secondary}對日主${dm}來說是${ROLE_PEOPLE[also].star}${few(also)}。`,
      so: say(ROLE_PEOPLE[also].close, life, W),
    },
    ...enough.map((r) => {
      const wx = roleWx(dm, r);
      return {
        tone: 'info',
        claim: ENOUGH_PEOPLE[r][life].claim,
        because: `「${wx}」是忌神（對${W}不利的五行），${wx}對日主${dm}來說是${ROLE_PEOPLE[r].star}：${enoughWhy(ys.strength, r, W)}，太多主${ROLE_TOO_MUCH[r]}。`,
        so: ENOUGH_PEOPLE[r][life].so,
      };
    }),
  ];
  const why = [
    { tone: 'info', text: `五種人照十神分：生日主的印，是照顧、指點${W}的人；和日主同五行的比劫，是並肩打拚的人；日主生的食傷，是${W}帶的人、聽${W}說話的人；日主剋的財，是帶資源和機會的人；剋日主的官殺，是給目標、管得住${W}的人。十神對到哪種人，是台灣常見的人事看法。` },
    { tone: 'info', text: `對${W}多重要照喜用、不照數量：喜用「${ys.primary}」那一類最需要、「${ys.secondary}」也需要，忌神「${ys.avoid.join('、')}」那幾類適量就好，其他平常。` },
  ];
  // 從格：兩派說法並列（八字卡也是這樣寫），不只講扶抑法這一邊
  if (ys.special) {
    const sp = roleOf(dm, ys.special.alt.primary);
    why.push({ tone: 'info', text: `這個盤合「${ys.special.name}」的條件：從格一派主張順勢，喜用改取「${ys.special.alt.primary}」，最需要的就換成${brief(sp)}。` });
  }
  return {
    levels,
    need,
    also,
    enough,
    life,
    badge: ROLE_PEOPLE[need].badge[life],
    // 忌神至少一類（身強、身弱各兩類，中和一類，都不會和喜用重疊），「適量就好」這半句一定有
    verdict: `${W}最需要${brief(need)}，其次是${brief(also)}；${enough.map(brief).join('和')}適量就好。`,
    points,
    closing: say(NEED_CLOSING, need, W),
    why,
    combos: [{ label: '家人關係', why: '家人之間誰幫誰、怎麼相處', go: ['destiny', { tool: 'family' }] }],
  };
}

/** 沒填出生時間：每一張可能的盤最需要的是哪一類（給 birth-variants 的 shareOf 用） */
export const needRoleOf = (bazi, ys) => roleOf(bazi.dayMaster.wx, ys.primary);

/**
 * 沒填出生時間（或時辰是推測的）時，最需要的那一類穩不穩：看得到的一行註明（使用者 12/15 規格「會因時辰改變的地方要註明」）。
 * @param {{need:string, same:{all?:boolean, none?:boolean, word?:string}, others:{role:string, word:string}[], guess?:boolean, window?:boolean, life?:'work'|'old'}} s
 *   same：和畫面上同一類的比例（word 是 birth-variants 的 shareWord）；none：沒有一個時辰排出這一類
 *   （沒時辰時畫面照三柱看，四柱排出來全部換成別類也是有的，這時不能說「不到一成」）；others：其他時辰最需要的類別和比例
 */
export function shareNote({ need, same, others = [], guess = false, window = false, life = 'work' }) {
  const head = `${guess ? '時辰是推測的' : '沒填出生時間'}：`;
  const scan = `${window ? '記得的時段裡' : '十二個'}時辰逐一排過`;
  // 和斷語同一套說法（ROLE_BRIEF）；說法裡本身有頓號（長輩、老師），一個一個用「」框起來才分得出是幾類
  const list = others.map((o) => `「${ROLE_BRIEF[o.role][life]}」（${o.word}）`).join('、');
  if (same.none) return `${head}上面照${guess ? '推測的時辰' : '年、月、日三柱'}看；${scan}，最需要的換成${list}。補上出生時間才準。`;
  if (same.all || !others.length) return `${head}${scan}，最需要的都是${ROLE_BRIEF[need][life]}。`;
  return `${head}${scan}，${same.word}的出生時間最需要的也是${ROLE_BRIEF[need][life]}；其他時辰換成${list}。`;
}
