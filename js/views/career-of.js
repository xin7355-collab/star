// 工作與未來方向的計算：工作頁（tool-career.js）和「整本報告」（report.js）共用同一份。
// 為什麼共用：以前整段寫在工作頁的畫面程式裡；報告要印同一批結論，各組一次很容易漏掉推測時辰、多胞胎借宮、
// 立春前三個月不排今年這類細節，同一個人在頁面上和 PDF 上變成兩個升官年。

import { ageToday, lifeAt, lateInYear, ADULT, isKid } from '../core/age.js';
import { careerMaster, careerPlan, sanitizeCareer } from '../core/jobs.js';
import { workFitReport } from '../core/work-fit.js';
import { callOf } from '../core/you-name.js';
import { ziweiOpts } from './profile.js';

export const EMPTY_CAREER = { current: '', tenure: '', priority: '', runway: '', targets: [] };
/** 名單上存著的「你的狀況」；沒填過是空的 */
export const savedCareer = (p) => sanitizeCareer(p.career) || EMPTY_CAREER;

/**
 * @param {object} p 名單上的人
 * @param {object|Promise<object>} profile views/profile.js 的 loadProfile（可以還在載入：和這裡的模組同時下載）
 * @param {object} input ctx.inputOf(p) 的出生資料
 * @param {object} opts 排盤設定
 */
export async function careerOf(p, profile, input, opts) {
  // 沒填出生時間（或時辰是推測的）：每個時辰都排一次盤，才講得出「幾成的出生時間」那一年是衝、是升官年
  const noTime = !input.time || !!input.timeGuess;
  const [prof, C, { buildLifeline }, { yongShen }, BV] = await Promise.all([
    profile, import('../core/career.js'), import('../core/lifeline.js'), import('../core/bazi.js'),
    noTime ? import('../core/birth-variants.js') : null]);
  const { natal, bazi, ziwei, lifePathNumber } = prof;
  const { today, mayaCount } = opts;
  const age = ageToday(input.date, today);
  // 孩子版、大人版、長輩版看今年的年紀（年份相減）：和人生時間軸、人生專題、我需要的人同一條線。
  // 以前用今天的實歲，今年滿 60、生日還沒到的人時間軸照長輩講、老師總評照大人講（第三十三輪，虛構的三叔）
  const life = lifeAt(input.date.y, today.y);
  const young = isKid(life);
  const tot = life === 'tot'; // 學齡前：判斷和上學的孩子一樣，做法換成大人陪著玩什麼
  const old = life === 'old';
  // 孩子的工作運從 18 歲那年排起（和人生專題財運、感情、置產同一條線）
  const from = young ? input.date.y + ADULT : null;
  const who = callOf(p, life);
  // byAge：前三年排到 60 歲以後的那幾年（快 60 歲的人）「這一年做什麼」照長輩講；60 歲前都是上班年紀，講法不變（第三十二輪）
  const build = (name) => C.buildCareer({ natal, bazi, ziwei, birth: input.date, bloodType: p.bloodType || '', today, lifePathNumber, from, who: name, young, tot, old, byAge: true });
  const r = build(who);
  const ok = !!(bazi && bazi.ok);
  const ys = ok ? yongShen(bazi) : null;
  // 工作時間軸排 30 年：下一個升官年常常在 10 年外（使用者問「沒有就要等到哪一年」）。
  // 建議路線、老師總評照舊只看前 10 年（前 10 年和只排 10 年的結果一樣，tests/career-promo.test.js）
  // 長輩不講升官年，排 10 年（以前 78 歲的人排到 108 歲）
  const L = ok ? buildLifeline({ bazi, ziwei, natal, birth: input.date, today, gender: p.gender, years: old ? 10 : 30, mayaCount, from }) : null;
  const years = L ? L.years.slice(0, 10) : [];
  // 衝、穩、守的講法看那一年的年紀：大人的 30 年排到 60 歲以後的年份講成動、穩、守（第三十二輪）。
  // 今年滿 60 的人（生日還沒到也算）整頁是長輩版：只排 10 年、不講升官年（第三十三輪起 old 就是年份相減，整條都在 60 歲以後的只有長輩）
  const timeline = C.careerTimeline(L ? L.years : [], r.future, { old });
  // 今年的流年快過完了（立春前三個月）：工作運卡最上面一句（升官年、長輩的適合開始新的事）從明年看（第四十一輪），
  // 和總評的時機同一條線（第三十六輪）；時間軸照舊列今年。孩子從 18 歲那年排起，碰不到
  const late = lateInYear(today, timeline[0]);
  let shares = null;
  let shareFailed = false;
  if (BV && timeline.length) {
    try {
      const raw = { ...input, time: null };
      delete raw.timeGuess;
      const vs = BV.birthVariants(raw, { gender: p.gender || null, sect: opts.sect, today, window: p.hourWindow || '' });
      // 時辰是推測的：上面的時間軸連推測時辰的紫微一起看，各種時辰也要照各自的紫微排，兩邊才比得起來
      const Z = input.timeGuess && ziwei ? await import('../core/ziwei.js') : null;
      const { rotateZiwei } = await import('../core/reading.js');
      const shift = prof.reading.twins ? prof.reading.twins.shift : 0;
      const ziweiAt = Z && ((v) => {
        const z = Z.buildZiwei(v.input, { gender: p.gender, solarTime: 'standard', at: today, ...ziweiOpts(opts) });
        return z.ok ? (shift ? rotateZiwei(z, shift) : z) : null;
      });
      shares = { ...BV.careerShares(vs, { natal, birth: input.date, today, gender: p.gender, years: timeline.length, mayaCount, from, late, ziwei: ziweiAt }), window: vs.window };
    } catch (e) {
      // 比例算不出來不擋時間軸；卡片上講清楚少了什麼（不默默不見）
      shareFailed = true;
    }
  }
  // 升官年：近 5 年有就列出來；沒有就講要等到哪一年（使用者的原話：「沒有就要等到哪一年」）
  const promo = C.promotionOutlook(timeline, { late });
  /**
   * 升官年的短句，只有大人有：孩子的升官年從 18 歲起算、還早；長輩不講升官年，總評的重點已經點名哪一年適合開始新的事。
   * 沒填出生時間：升官年跟著時辰走，這一句幾成的時辰是這樣也要講（逐年的比例在工作運卡）
   * @param {string[]} seen 旁邊已經寫了的句子：點名過的年份不重講
   */
  const promoLineOf = (seen) => {
    const line = young || old ? '' : C.promoShort(promo, { birthYear: input.date.y, seen });
    const x = line && shares ? shares.first.get(promo.first ? promo.first.year : 0) || 0 : 1;
    return x >= 0.995 ? line : `${line.replace(/。$/, '')}（${input.timeGuess ? '時辰是推測的' : '沒填出生時間'}，${BV.shareWord(x)}的時辰是這樣）。`;
  };
  return {
    C, BV, age, life, young, tot, old, from, who, r, timeline, late, shares, shareFailed, promo, promoLineOf,
    /** 換一個稱呼重排一次（報告的匿名版寫「你」） */
    build,
    /**
     * 老師總評、選項比一比、綜合推薦。
     * today：今年的流年快過完時（立春前三個月），總評的時機從明年排（第三十六輪）
     * @param {object} state 「你的狀況」：畫面上還沒存的也算
     */
    planOf: (state, { name = who, career = r } = {}) => careerPlan({ ...state, ranked: career.ranked, ys, years, name, age, life, quiz: p.quiz || null, birthYear: input.date.y, today }),
  };
}

/**
 * 整本報告「工作」那一章（core/report.js）：適合什麼工作、老師總評、升官年那一句、天賦是哪幾家看出來的。參數和工作頁一樣。
 * @param {object} cr careerOf 的結果
 * @param {string} name 用誰的口氣講：匿名版寫「你」，整份重排一次，不事後換字
 * @returns {object|null} 沒有一家看得出天賦時是 null（工作頁那時也沒有「適合什麼工作」那張卡）
 */
export function workOf(cr, p, name) {
  const r = name === cr.who ? cr.r : cr.build(name);
  const plan = cr.planOf(savedCareer(p), { name, career: r });
  // 沒在上班（待業、學生、全職照顧家庭、退休）：不講升遷
  const status = plan.from && plan.from.status ? plan.from.id : '';
  const fit = workFitReport({ career: r, quiz: p.quiz || null, pool: plan.pool, name, young: cr.young, tot: cr.tot, old: cr.old, age: cr.age, status });
  if (!fit) return null;
  const total = careerMaster(plan, r.natures);
  return {
    fit,
    total,
    promo: status ? '' : cr.promoLineOf(total.points.filter((x) => x.kind === 'when').map((x) => x.claim)),
    systems: r.points.map((x) => x.system),
  };
}
