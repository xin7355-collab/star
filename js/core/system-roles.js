// 哪一種問題主要看哪幾家（V2 的 CROSS-SYSTEM-ENGINE.md 第 3 節，2026-12-22）。
// 為什麼要有這張表：幾家說法不同時，使用者要的是「那我先照誰」。以前每一家都一樣大，交叉分析只列兩邊、給兩個相反的做法；
// 綜合解讀的「最明顯的特質」也可能只有生命靈數和瑪雅這樣說，八字、紫微、占星一家都沒提（288 位虛構人物有 17 位）。
//
// ・主要（main）：先講、先照它做；說法一致才有得照，它們自己就不同時不硬挑一邊。
// ・參考（aid）：照樣列出來，說相反也寫，不單獨當結論。這不是投票的權重，哪一家都不加分、不打折。
// ・天象、農民曆大家都一樣，不在表裡（交叉分析放「大環境」）。
// 只放「同一個問題好幾家一起看」的五種；起卦、方位、擇日、配對各自就是一個工具，看哪幾家寫在 docs/GUIDE.md。
// 姓名學在規格的個性參考裡，App 只列在綜合解讀的文字、不拿來比哪幾家一致，所以不在表裡。
// 規格沒列、App 本來就在用的（每天的紫微流日、生命靈數流日數）放參考，不拿掉：拿掉會改掉使用者每天看的判斷。

export const ROLES = {
  natal: { main: ['八字', '紫微', '占星'], aid: ['生命靈數', '瑪雅', '血型'] },
  decade: { main: ['八字', '紫微'], aid: [] },
  year: { main: ['八字', '紫微'], aid: ['占星', '生命靈數', '瑪雅'] },
  month: { main: ['八字', '紫微'], aid: ['占星'] },
  day: { main: ['八字', '占星'], aid: ['紫微', '生命靈數', '瑪雅'] },
};
// 交叉分析把瑪雅寫成「瑪雅曆」，和綜合解讀是同一家
const plainName = (name) => (name === '瑪雅曆' ? '瑪雅' : name);

/** 這一家在這種問題上是主要還是參考；表裡沒有的（大環境、這段期間沒有看法的）回 null */
export function systemRole(question, name) {
  const { main, aid } = ROLES[question];
  const n = plainName(name);
  return main.includes(n) ? 'main' : aid.includes(n) ? 'aid' : null;
}

/** 說這件事的幾家裡，有沒有一家是主要看的（排序用：主要看的有說才排前面） */
export const backedByMain = (question, names) => names.some((n) => systemRole(question, n) === 'main');

/** 「主要看八字、紫微，其他系統當參考。」 */
export const rolesLine = (question) => `主要看${ROLES[question].main.join('、')}，其他系統當參考。`;
