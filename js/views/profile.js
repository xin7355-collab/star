// 一個人的各系統命盤一次算好：綜合解讀、工作與方向、開運佈置、解惑共用同一份結果。
// 為什麼要共用：每個畫面各自組一次很容易漏掉多胞胎借宮、瑪雅加時分這類細節，同一個人在不同畫面看到不同說法。
import { SIGNS, mainSunSign } from '../core/zodiac.js';

/** 八字排不出來時，「一張圖看完」「整本報告」都做不出來，要說怎麼補 */
export const NO_BAZI = '這個人的八字排不出來（生日資料不完整）：到「我的」編輯後重新儲存。';
/**
 * 分享面板上的一句話（不印在圖上）：立春和過年中間出生的人，圖上寫的生肖只是其中一種算法，
 * 收到圖的人對不起來時，知道為什麼、去哪裡換。其他人是空字串
 */
export const animalNote = (p, { bazi }) => (bazi && bazi.zodiac.note ? `${p.name}屬${bazi.zodiac.name}（${bazi.zodiac.note}）。要換成另一種：命盤的「排盤設定」→「生肖從哪天換」。` : '');

/** 紫微的派別設定（排盤設定裡選的）：子時換日和八字一致 */
export const ziweiOpts = (opts) => ({ sect: opts.sect || 1, school: opts.ziweiSchool || 'default', yearDivide: opts.ziweiYear || 'normal' });

/** 沒有出生時間、那天太陽又換星座：先講清楚照哪一座看（以前只有「我的」那頁講，這裡直接寫成一定是那一座） */
function sunNote(natal) {
  if (!natal || !natal.sun || natal.sun.certain) return null;
  const [a, b] = natal.sun.options.map((i) => SIGNS[i].name);
  return `出生那天 ${natal.sun.switchLocal} 太陽從${a}換到${b}：沒有出生時間，先照佔那天比較久的${SIGNS[mainSunSign(natal)].name}看。`;
}

/**
 * 這個人的紫微命盤（多胞胎借宮後的）：一個月、一年的答案要八字、紫微兩家一起看（core/verdict-span.js）。
 * 沒有出生時間、性別，或排不出來就是 null，等級只看八字
 */
export async function ziweiOf(ctx, p, input, opts) {
  if (!input.time || !(p.gender === '男' || p.gender === '女')) return null;
  const [Z, R] = await Promise.all([import('../core/ziwei.js'), import('../core/reading.js')]);
  const z = Z.buildZiwei(input, { gender: p.gender, solarTime: opts.solarTime, at: opts.today, ...ziweiOpts(opts) });
  if (!z.ok) return null;
  const twins = R.twinsInfo({ birthOrder: p.birthOrder || 0, hasTime: true, method: ctx.getSettings().twinMethod });
  return twins && twins.shift ? R.rotateZiwei(z, twins.shift) : z;
}

/**
 * @param ctx app 的共用介面（natalOf、getSettings）
 * @param p 名單上的人
 * @param input ctx.inputOf(p) 的出生資料
 * @param opts { gender, sect, solarTime, today }
 * @param {{mayaTime?:{h,mi}|null, withName?:boolean}} extra
 */
export async function loadProfile(ctx, p, input, opts, { mayaTime = null, withName = true } = {}) {
  const [B, Z, M, C, CAL, R, NM] = await Promise.all([
    import('../core/bazi.js'), import('../core/ziwei.js'), import('../core/maya.js'), import('../core/chenggu.js'),
    import('../core/calendar.js'), import('../core/reading.js'), withName && p.fullName ? import('../core/name.js') : null,
  ]);
  const natal = ctx.natalOf(p);
  const bz = B.buildBazi(input, opts);
  const bazi = bz.ok ? bz : null;
  const zw = input.time && (p.gender === '男' || p.gender === '女') ? Z.buildZiwei(input, { gender: p.gender, solarTime: opts.solarTime, at: opts.today, ...ziweiOpts(opts) }) : null;
  let chenggu = null;
  if (input.time && bazi) {
    const clk = B.baziClock(input, { solarTime: opts.solarTime });
    if (clk.ok) {
      const l = CAL.solarToLunar(clk.clock);
      chenggu = C.chengGu({ yearGanZhi: bazi.pillars[0].gan + bazi.pillars[0].zhi, lunarMonth: l.month, lunarDay: l.day, hour: clk.clock.h });
    }
  }
  let name = null;
  if (NM) {
    try {
      name = NM.analyzeName(p.fullName, await NM.loadNameData(), { bazi });
    } catch {
      name = null; // 康熙筆畫資料載入失敗時，其他系統照常解讀
    }
  }
  const maya = M.computeMaya(input.date, mayaTime);
  const reading = R.buildReading({
    natal, bazi, ziwei: zw && zw.ok ? zw : null, birth: input.date, maya, name, chenggu,
    today: opts.today, gender: p.gender || null, birthOrder: p.birthOrder || 0, twinMethod: ctx.getSettings().twinMethod, bloodType: p.bloodType || '',
    mayaCount: opts.mayaCount || 'dreamspell',
  });
  // 多胞胎借宮後的紫微盤（綜合解讀內部也用這張）
  const ziwei = zw && zw.ok ? (reading.twins && reading.twins.shift ? R.rotateZiwei(zw, reading.twins.shift) : zw) : null;
  // 綜合解讀用到月柱、時柱、紫微命宮和上升星座：出生時間靠近交界時先講一句，細節在八字、紫微命盤上方和「我的」星盤
  const edgeParts = [];
  if (bazi && bazi.edges.month && !bazi.edges.month.byDay) edgeParts.push(bazi.edges.month.pillars.年柱 ? '年柱、月柱' : '月柱');
  // jst：台灣日本時代出生，減 1 小時排（有些老師這樣排）日柱或時柱不同
  const pillarEdge = (name) => bazi && [bazi.edges.hour, bazi.edges.jst].some((e) => e && e.pillars[name]);
  if (pillarEdge('日柱')) edgeParts.push('日柱');
  if (pillarEdge('時柱') || (bazi && bazi.edges.solar)) edgeParts.push('時柱');
  if (zw && zw.ok && zw.uncertain.length) edgeParts.push('紫微命宮');
  const risingEdge = natal && natal.risingEdge;
  if (risingEdge) edgeParts.push('上升星座');
  const where = [edgeParts.length > (risingEdge ? 1 : 0) && '八字、紫微命盤上方', risingEdge && '「我的」星盤'].filter(Boolean).join('和');
  const edgeNote = edgeParts.length ? `出生時間靠近交界：${edgeParts.join('、')}可能不同，下面的解讀也會跟著變；細節看${where}的提醒。` : sunNote(natal);
  const missing = [];
  if (!input.time) missing.push('出生時間（上升星座、紫微、稱骨）');
  if (!p.gender) missing.push('性別（紫微、大運、個人吉方）');
  if (!p.fullName) missing.push('本名（姓名學）');
  if (!p.bloodType) missing.push('血型（選填）');
  return { natal, bazi, ziwei, ziweiError: zw && !zw.ok ? zw.error : null, maya, name, chenggu, reading, lifePathNumber: reading.lifePathNumber, missing, edgeNote };
}

/**
 * 人生專題（財運、感情、貴人…）共用的資料：人生專題頁、「一張圖看完」、整本報告用同一份，同一個人同一題才不會兩種說法。
 * @param prof loadProfile 的結果
 */
export async function topicsOf(p, prof, input, opts) {
  const [T, Z, MK, MT] = await Promise.all([import('../core/topics.js'), import('../core/ziwei.js'), import('../core/maya-kin.js'), import('../core/maya-texts.js')]);
  // 瑪雅支持位：貴人專題用一句話（瑪雅的規則在 maya-master，這裡只拿結果）
  const kin = MK.mayaKin(input.date, opts.mayaCount);
  const analog = kin ? MK.kinInfo(kin.oracle.analog.kin) : null;
  return T.topicContext({
    bazi: prof.bazi, ziwei: prof.ziwei, natal: prof.natal, reading: prof.reading, quiz: p.quiz || null, gender: p.gender || '', today: opts.today,
    table: prof.ziwei ? Z.yearMutagenTable({ school: opts.ziweiSchool, yearDivide: opts.ziweiYear, sect: opts.sect }) : null,
    lifePath: prof.lifePathNumber, mayaAnalog: analog ? `「${analog.title}」（擅長${MT.SEAL_SELF[analog.seal.n].skill}）` : null,
  });
}
