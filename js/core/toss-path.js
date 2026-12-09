// 擲銅錢（俯瞰）的動畫軌跡：純計算、不碰畫面，單元測試直接量「順不順」。
// 為什麼自己算關鍵影格：瀏覽器在兩個關鍵影格之間走直線；只給四、五個點，拋物線會折成幾段，
// 翻面也可能一格轉太多、看起來像倒轉（2026-12-08 實測：1080 度擠在半秒內，一格轉 145 度）。
// 這裡把整段切成很多小段，每一段的轉角都在門檻內；落桌、彈起的那一刻一定是關鍵影格（不會被直線補成圓弧）。

/** 60Hz 一格幾毫秒 */
export const FRAME_MS = 1000 / 60;
/** 翻面每一格最多轉幾度：超過約 20 度，眼睛會看成倒轉或跳格 */
export const MAX_FLIP_PER_FRAME = 16;

// 時間分三段（0～1）：滑出殼口飛起來到落桌（HOP）、彈一下再落桌（BOUNCE）、平躺晃幾下停住（到 1）
export const HOP = 0.64;
export const BOUNCE = 0.8;
const BOUNCE_HEIGHT = 0.2; // 彈起來的高度是第一跳的幾成
const LIFT = 0.32; // 最高點時看起來大幾成（俯瞰：越高越靠近眼睛）
const FADE_IN = 0.06; // 一開始還在殼口下面：這段時間從看不到變成看得到
const WOBBLE_DEG = 12; // 落定時像真的硬幣一樣晃幾下：最大歪幾度（時間太短會再調小，免得一格晃太多）
const WOBBLE_TURNS = 2;
const SHADOW_REST = { x: 2, y: 3, opacity: 0.55 };

const easeOut = (k) => 1 - (1 - k) ** 3;
const round = (n, d = 1) => {
  const v = Math.round(n * 10 ** d) / 10 ** d;
  return Object.is(v, -0) ? 0 : v;
};

/** 這一刻離桌面多高（0～1，1＝第一跳的最高點） */
export function heightAt(t) {
  if (t <= HOP) {
    const u = t / HOP;
    return 4 * u * (1 - u);
  }
  if (t <= BOUNCE) {
    const v = (t - HOP) / (BOUNCE - HOP);
    return BOUNCE_HEIGHT * 4 * v * (1 - v);
  }
  return 0;
}

/** 在桌面上走了全程的幾成：空中等速（拋體的水平速度不變），落桌後變慢，最後滑一點點停住 */
function groundAt(t) {
  if (t <= HOP) return 0.86 * (t / HOP);
  if (t <= BOUNCE) return 0.86 + 0.11 * ((t - HOP) / (BOUNCE - HOP));
  return 0.97 + 0.03 * easeOut((t - BOUNCE) / (1 - BOUNCE));
}

/**
 * 翻幾度才落在對的那一面：背面朝上要轉奇數個半圈、字面朝上要偶數個半圈；在不超過每格門檻的前提下轉越多圈越好看。
 * 時間短到連半圈都放不下時，背面仍然轉半圈（落在對的那一面比順重要），字面就不翻。
 */
export function flipTurn(back, duration) {
  const frames = (HOP * duration) / FRAME_MS;
  let half = Math.floor((frames * MAX_FLIP_PER_FRAME) / 180);
  if (half % 2 !== (back ? 1 : 0)) half -= 1;
  if (half < 0) half = back ? 1 : 0;
  return half * 180;
}

/**
 * 落定時晃的角度（t 在 BOUNCE 之後）：越晃越小，最後剛好停在 0。
 * 晃得最快是剛落定那一刻（每單位時間 amp × 2π × 圈數）；amp 依時間長短調小，每一格不超過翻面的門檻。
 */
function wobbleAt(t, duration) {
  if (t <= BOUNCE) return 0;
  const frames = ((1 - BOUNCE) * duration) / FRAME_MS;
  const amp = Math.min(WOBBLE_DEG, (0.9 * MAX_FLIP_PER_FRAME * frames) / (2 * Math.PI * WOBBLE_TURNS));
  const w = (t - BOUNCE) / (1 - BOUNCE);
  return amp * Math.exp(-3 * w) * Math.sin(2 * Math.PI * WOBBLE_TURNS * w) * (1 - w);
}

/**
 * 取樣的時間點：每一段各自等分，落桌（HOP）、彈完落桌（BOUNCE）一定是關鍵影格（高度剛好是 0 的轉折點）。
 * 晃停那段取得最密：一圈 12 個點，直線補起來才像圓滑的晃動，不會變成三角波。
 */
function samples() {
  const seg = (a, b, n) => Array.from({ length: n }, (_, i) => a + ((b - a) * i) / n);
  return [...seg(0, HOP, 26), ...seg(HOP, BOUNCE, 8), ...seg(BOUNCE, 1, 12 * WOBBLE_TURNS), 1];
}

/**
 * 一枚銅錢從殼口飛到落點（俯瞰）的關鍵影格。座標以落點為原點（px），from 是殼口相對落點的位置。
 * 俯瞰看不到高度，用三件事表現：越高越大（scale）、影子離越遠越淡（光從左上照下來）、翻面時圓被壓扁（rotateX＋透視）。
 * @param {{ from:{x:number,y:number}, back:boolean, spinFrom:number, spinTo:number, duration:number }} o
 *   spinFrom、spinTo：在桌面上轉的角度（度），從殼口出來時、落定時
 * @returns {{ fly:object[], spin:object[], shadow:object[], turn:number,
 *   rest:{ fly:string, spin:string, shadow:string, shadowOpacity:number } }}
 *   fly、spin、shadow 是 Element.animate() 的關鍵影格；rest 是播完後要留在元素上的樣子（和最後一格一樣）
 */
export function coinFlight({ from, back, spinFrom, spinTo, duration }) {
  const turn = flipTurn(back, duration);
  const fly = [];
  const spin = [];
  const shadow = [];
  for (const t of samples()) {
    const hgt = heightAt(t);
    const left = 1 - groundAt(t);
    const x = round(from.x * left);
    const y = round(from.y * left);
    const rz = round(spinFrom + (spinTo - spinFrom) * easeOut(Math.min(1, t / BOUNCE)));
    const seen = Math.min(1, t / FADE_IN);
    const offset = round(t, 4);
    fly.push({ offset, transform: `translate(${x}px, ${y}px) rotate(${rz}deg) scale(${round(1 + LIFT * hgt, 3)})`, opacity: round(seen, 3) });
    const flip = t <= HOP ? turn * (t / HOP) : turn;
    spin.push({ offset, transform: `rotateX(${round(flip + wobbleAt(t, duration), 2)}deg)` });
    shadow.push({
      offset,
      transform: `translate(${round(x + SHADOW_REST.x + 12 * hgt)}px, ${round(y + SHADOW_REST.y + 16 * hgt)}px) scale(${round(1 - 0.2 * hgt, 3)})`,
      opacity: round(SHADOW_REST.opacity * (1 - 0.55 * hgt) * seen, 3),
    });
  }
  const rest = {
    fly: `translate(0px, 0px) rotate(${round(spinTo)}deg) scale(1)`,
    spin: `rotateX(${back ? 180 : 0}deg)`,
    shadow: `translate(${SHADOW_REST.x}px, ${SHADOW_REST.y}px) scale(1)`,
    shadowOpacity: SHADOW_REST.opacity,
  };
  return { fly, spin, shadow, turn, rest };
}
