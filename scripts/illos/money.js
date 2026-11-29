/**
 * Money: four stacks of coins of uneven height. The pointer picks the stack
 * nearest it on screen; its top coin lifts as if taken, and the stacks beside
 * it lift theirs less, staggered outwards. At rest the tallest stack's top coin
 * holds the bright edge. The slider is the lift, in world units.
 */
const { Cam, circ, facing, fit, prism, proj, put, solid, mk, tween, tset, tval, tdone, register, pointer, disposer } = HL;

const R = 15, T = 3.6, GAP = 1.1, B = 2.4, STEP = 45;
// x, y, coins: uneven heights and a loose zig-zag, so rest is already a composition
const STACKS = [[0, 22, 3], [34, 4, 6], [70, 26, 2], [104, 8, 7]];
const LIFTMAX = 24;
const ring = (cx, cy, r) => circ(r, 40).map((q) => ({ ...q, u: q.u + cx, v: q.v + cy }));

function mount({ stage, svg, read }, value) {
  const bag = disposer();
  let lift = value;
  const C = Cam(45, 0.5, 2.6);
  const ext = [];
  for (const [x, y, n] of STACKS) {
    const top = n * (T + GAP) + LIFTMAX;
    for (const [dx, dy] of [[-R, -R], [R, R], [R, -R], [-R, R]]) ext.push([x + dx, y + dy, 0], [x + dx, y + dy, top]);
  }
  fit(C, ext, 200, 170);
  const P = proj(C), front = facing(C);
  const g = mk("g", {}, svg);

  // paint back to front: stacks by x + y, coins bottom to top
  const order = STACKS.map((s, i) => i).sort((a, b) => STACKS[a][0] + STACKS[a][1] - STACKS[b][0] - STACKS[b][1]);
  const stacks = [];
  for (const i of order) {
    const [x, y, n] = STACKS[i];
    const outer = ring(x, y, R), inner = ring(x, y, R - B), coins = [];
    for (let k = 0; k < n; k++) {
      const el = solid(g), z0 = k * (T + GAP);
      if (k < n - 1) put(el, prism(P, front, outer, inner, z0, z0 + T));
      coins.push(el);
    }
    stacks[i] = { x, y, n, outer, inner, coins, z: tween(0), drawn: NaN };
  }
  const tallest = STACKS.reduce((a, s, i) => (s[2] > STACKS[a][2] ? i : a), 0);
  // the rest centre of each stack on screen: the pick never reads a moving coin (rule 01)
  const cx = STACKS.map(([x, y]) => P(x, y, 0)[0]);

  function drawTop(s, now) {
    const z = tval(s.z, now);
    if (z === s.drawn) return;
    s.drawn = z;
    const z0 = (s.n - 1) * (T + GAP) + z;
    put(s.coins[s.n - 1], prism(P, front, s.outer, s.inner, z0, z0 + T));
  }
  const L = register(stage, (_dt, now) => {
    let moving = false;
    for (const s of stacks) { drawTop(s, now); if (!tdone(s.z, now)) moving = true; }
    return moving;
  });
  bag.add(L.unregister);

  let act = -1;
  function hilite(a) {
    stacks.forEach((s, i) => s.coins[s.n - 1].sil.classList.toggle("hi", i === (a < 0 ? tallest : a)));
  }
  function choose(a) {
    if (a === act) return;
    const now = performance.now(), from = a >= 0 ? a : act;
    act = a;
    stacks.forEach((s, i) => {
      const d = Math.abs(i - from);
      const to = a < 0 ? 0 : i === a ? lift : d === 1 ? lift * 0.3 : 0;
      tset(s.z, to, now, d * STEP);
    });
    hilite(a);
    read.textContent = a < 0 ? "rest" : `stack ${a + 1}·${STACKS[a][2]}`;
    L.wake();
  }
  const nearest = (sx) => cx.reduce((b, x, i) => (Math.abs(x - sx) < Math.abs(cx[b] - sx) ? i : b), 0);
  hilite(-1);
  read.textContent = "rest";
  bag.add(pointer(stage, { move: (p) => choose(nearest(p[0])), leave: () => choose(-1) }));
  bag.add(() => svg.replaceChildren());

  return {
    set: (v) => { lift = v; const a = act; act = -2; choose(a); },
    destroy: bag.dispose,
  };
}

hairline({
  name: "money",
  means: "Four stacks of coins: the stack under the pointer lifts its top coin, and the stacks beside it lift theirs less.",
  rules: [1, 2, 4, 5],
  range: [6, 14, 24],
  mount,
});
