// 搖手機偵測（擲銅錢的龜殼用）：手機的加速度一直進來，判斷「開始搖了」和「停下來了，該灑出來」。
// 不碰畫面，單元測試直接餵假的加速度。結果早就由 iching-coins.js 的加密亂數決定，這裡只管什麼時候演。
//
// 為什麼這樣判斷：
// ・用去掉重力的加速度（iPhone 的 DeviceMotionEvent.acceleration）。沒有的話用含重力的值，扣掉慢慢追上的重力估計。
// ・一次「峰」要超過門檻，而且要先掉到門檻一半以下才算下一次：一直維持在高點（例如手機往下掉）只算一次。
// ・1.2 秒內要有 3 次峰才算開始搖：手機被碰一下會有「加速、煞車」兩次峰，不能就這樣灑出來。
// ・開始以後 0.45 秒沒有新的峰＝停下來了（一般搖晃每 0.12～0.25 秒就有一次峰）；一直搖到 4 秒也直接灑，不用搖到手痠。

export const SHAKE = Object.freeze({
  threshold: 9, // m/s²，約 0.9 個重力；走路、拿起手機約 2～5
  peaks: 3,
  window: 1200,
  calmMs: 450,
  maxMs: 4000,
  alpha: 0.9, // 重力估計每次只往新值靠 10%：搖晃一來一回的時間內追不上，留下來的就是搖的力道
});

const finite3 = (v) => !!v && Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z);

/**
 * @param {Partial<typeof SHAKE>} [opts]
 * @returns {{ push:(sample:{linear?:object|null, withGravity?:object|null}, t:number)=>('start'|'spill'|null),
 *   poll:(t:number)=>('spill'|null), reset:()=>void, readonly phase:'idle'|'shaking'|'done' }}
 */
export function createShakeDetector(opts = {}) {
  const o = { ...SHAKE, ...opts };
  let phase = 'idle';
  let armed = true;
  let peaks = [];
  let started = 0;
  let lastPeak = 0;
  let gravity = null;

  /** 這一筆的搖晃力道（m/s²）；兩種加速度都沒有、或有不是數字的值，回傳 null（不算數） */
  function strength(sample) {
    if (!sample) return null;
    if (finite3(sample.linear)) return Math.hypot(sample.linear.x, sample.linear.y, sample.linear.z);
    if (!finite3(sample.withGravity)) return null;
    const a = sample.withGravity;
    if (!gravity) {
      // 第一筆當作靜止時的重力：剛打開時手機通常拿著不動
      gravity = { x: a.x, y: a.y, z: a.z };
      return 0;
    }
    const k = o.alpha;
    gravity = { x: k * gravity.x + (1 - k) * a.x, y: k * gravity.y + (1 - k) * a.y, z: k * gravity.z + (1 - k) * a.z };
    return Math.hypot(a.x - gravity.x, a.y - gravity.y, a.z - gravity.z);
  }

  /** 搖到一半時，沒有新資料也要能判斷「停下來了」（畫面用計時器每隔一下問一次） */
  function poll(t) {
    if (phase !== 'shaking') return null;
    if (t - lastPeak >= o.calmMs || t - started >= o.maxMs) {
      phase = 'done';
      return 'spill';
    }
    return null;
  }

  function push(sample, t) {
    if (phase === 'done') return null;
    const m = strength(sample);
    if (m === null) return poll(t);
    if (armed && m >= o.threshold) {
      armed = false;
      lastPeak = t;
      if (phase === 'idle') {
        peaks = peaks.filter((p) => t - p <= o.window);
        peaks.push(t);
        if (peaks.length >= o.peaks) {
          phase = 'shaking';
          started = t;
          peaks = [];
          return 'start';
        }
      }
    } else if (!armed && m < o.threshold / 2) {
      armed = true;
    }
    return poll(t);
  }

  function reset() {
    phase = 'idle';
    armed = true;
    peaks = [];
    started = 0;
    lastPeak = 0;
    gravity = null;
  }

  return {
    push,
    poll,
    reset,
    get phase() {
      return phase;
    },
  };
}
