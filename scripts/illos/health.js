/**
 * Health: a potted plant with six leaves. The leaves turn toward the pointer
 * on springs: the ones beside it swing round, the one facing it bows to it,
 * and the ones facing away move least. At rest the tallest leaf holds the
 * bright edge. The slider is the largest turn, in degrees.
 */
const { Cam, circ, facing, fit, hull, open, poly, proj, rad, ringAt, run, unproj, solid, mk, spring, stepS, register, pointer, disposer } = HL;

// azimuth and elevation in degrees, length
const LEAVES = [[25, 50, 40], [95, 60, 44], [150, 46, 38], [210, 64, 46], [275, 52, 42], [330, 58, 40]];
const SOIL = 33, FOOT = 15, TOPR = 22, LIP = 25, LIPZ = 27, TURNMAX = 36, TALL = 3, K = 9;
const ring = (r, n = 64) => circ(r, n);

/** A leaf's midrib and outline, turned by `tn` and bowed by `bw` degrees. */
function leaf([az, el, len], tn, bw) {
  const a = rad(az + tn), e = rad(el - bw), dx = Math.cos(e) * Math.cos(a), dy = Math.cos(e) * Math.sin(a), dz = Math.sin(e);
  const ex = -Math.sin(a), ey = Math.cos(a), w = len * 0.17;
  const mid = [], left = [], right = [];
  for (let k = 0; k <= K; k++) {
    const t = k / K, bend = t * t;
    const c = [2 * Math.cos(a) + len * t * dx, 2 * Math.sin(a) + len * t * dy, SOIL + len * t * dz - 0.18 * len * bend];
    const half = w * Math.pow(Math.sin(Math.PI * t), 0.85);
    mid.push(c);
    left.push([c[0] + ex * half, c[1] + ey * half, c[2]]);
    right.push([c[0] - ex * half, c[1] - ey * half, c[2]]);
  }
  return { mid, outline: left.concat(right.reverse()) };
}

function mount({ stage, svg, read }, value) {
  const bag = disposer();
  let lean = value;
  const C = Cam(45, 0.5, 3.05);
  const ext = [[-LIP, -LIP, 0], [LIP, LIP, 0], [LIP, -LIP, 0], [-LIP, LIP, 0]];
  for (const L of LEAVES) for (const [tn, bw] of [[TURNMAX, 0], [-TURNMAX, 0], [0, TURNMAX * 0.6], [TURNMAX, TURNMAX * 0.6], [-TURNMAX, TURNMAX * 0.6]]) ext.push(...leaf(L, tn, bw).outline);
  fit(C, ext, 200, 160);
  const P = proj(C), front = facing(C);
  const pts = (list) => list.map((p) => P(p[0], p[1], p[2]));
  const g = mk("g", {}, svg);

  // the pot: a tapered body under a lip; the lip's inner edge is the soil line
  const body = solid(g), lip = solid(g);
  body.sil.setAttribute("d", poly(hull(ringAt(P, ring(FOOT), 0).concat(ringAt(P, ring(TOPR), LIPZ)))));
  lip.sil.setAttribute("d", poly(hull(ringAt(P, ring(LIP), LIPZ).concat(ringAt(P, ring(LIP), SOIL + 1)))));
  lip.cr.setAttribute("d", open(ringAt(P, run(ring(LIP - 3), front), SOIL + 1)));

  // leaves back to front by where their middles stand at rest
  const order = LEAVES.map((L, i) => i).sort((i, j) => {
    const a = leaf(LEAVES[i], 0, 0).mid[K >> 1], b = leaf(LEAVES[j], 0, 0).mid[K >> 1];
    return a[0] + a[1] - b[0] - b[1];
  });
  const leaves = [];
  for (const i of order) leaves[i] = { el: solid(g), sx: spring(0), sy: spring(0), drawn: "" };
  function draw(i) {
    const o = leaves[i], key = o.sx.x.toFixed(2) + o.sy.x.toFixed(2);
    if (key === o.drawn) return;
    o.drawn = key;
    const f = leaf(LEAVES[i], o.sx.x, o.sy.x);
    o.el.sil.setAttribute("d", poly(pts(f.outline)));
    o.el.cr.setAttribute("d", open(pts(f.mid.slice(1, K))));
  }
  const L = register(stage, (dt) => {
    let moving = false;
    leaves.forEach((o, i) => { if (stepS(o.sx, dt)) moving = true; if (stepS(o.sy, dt)) moving = true; draw(i); });
    return moving;
  });
  bag.add(L.unregister);

  let dir = null, at = -2;
  function aim() {
    let best = -1, bw = -2;
    leaves.forEach((o, i) => {
      if (!dir) { o.sx.t = 0; o.sy.t = 0; return; }
      // beside the pointer a leaf swings round to it; facing it, it bows; facing away, it hardly moves
      const diff = ((dir.az - rad(LEAVES[i][0]) + 3 * Math.PI) % (2 * Math.PI)) - Math.PI, c = Math.cos(diff);
      o.sx.t = Math.sign(diff) * Math.min(Math.abs(diff) * 57.3, lean) * (0.4 + 0.6 * Math.max(0, Math.sin(Math.abs(diff))));
      o.sy.t = lean * 0.6 * Math.max(0, c);
      if (c > bw) { bw = c; best = i; }
    });
    if (best !== at) {
      at = best;
      leaves.forEach((o, i) => o.el.sil.classList.toggle("hi", i === (best < 0 ? TALL : best)));
      read.textContent = best < 0 ? "rest" : `leaf ${best + 1}`;
    }
    L.wake();
  }
  // the pointer is read on a fixed plane through the leaves, never on a leaf (rule 01)
  function move([x, y]) {
    const [wx, wy] = unproj(C, x, y, SOIL + 28);
    dir = Math.hypot(wx, wy) < 4 ? dir : { az: Math.atan2(wy, wx) };
    aim();
  }
  aim();
  bag.add(pointer(stage, { move, leave: () => { dir = null; aim(); } }));
  bag.add(() => svg.replaceChildren());

  return {
    set: (v) => { lean = v; aim(); },
    destroy: bag.dispose,
  };
}

hairline({
  name: "health",
  means: "A potted plant: its six leaves turn toward the pointer on springs; the one facing it bows, those facing away move least.",
  rules: [1, 3, 4, 8],
  range: [14, 24, 36],
  mount,
});
