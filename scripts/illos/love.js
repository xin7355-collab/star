/**
 * Love: two tea cups on an oval tray, standing apart. The pointer over the
 * tray slides them together until the rims almost touch; the cup nearer the
 * pointer sets off first. At rest the left cup holds the bright rim. The slider
 * is how far apart they stand, in world units from the tray's centre.
 */
const { Cam, circ, facing, fit, hull, open, poly, proj, ringAt, run, unproj, solid, mk, tween, tset, tval, tdone, register, pointer, disposer } = HL;

const TA = 68, TB = 36, TH = 4, FOOT = 9, TOP = 15, CH = 22, MEET = TOP + 1.5, STEP = 60, FWD = 6;
// along D the two cups sit side by side on screen, at equal depth; N points at the viewer
const DX = Math.SQRT1_2, DY = -Math.SQRT1_2, NX = Math.SQRT1_2, NY = Math.SQRT1_2;
const ring = (cx, cy, r, n = 48) => circ(r, n).map((q) => ({ ...q, u: q.u + cx, v: q.v + cy }));
/** An oval along D, a by b, with its normals, so the tray is long where the cups travel. */
function oval(a, b, n = 96) {
  const out = [];
  for (let k = 0; k < n; k++) {
    const t = (k / n) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t);
    const gu = (c / a) * DX + (s / b) * NX, gv = (c / a) * DY + (s / b) * NY, l = Math.hypot(gu, gv);
    out.push({ u: a * c * DX + b * s * NX, v: a * c * DY + b * s * NY, nu: gu / l, nv: gv / l });
  }
  return out;
}

function mount({ stage, svg, read }, value) {
  const bag = disposer();
  let apart = value;
  const C = Cam(45, 0.5, 2.6);
  const far = 46 + TOP, edge = oval(TA, TB).map((q) => [q.u, q.v, 0]);
  fit(C, [...edge, [-far * DX, -far * DY, TH + CH + 8], [far * DX, far * DY, TH + CH + 8]], 200, 166);
  const P = proj(C), front = facing(C);
  const g = mk("g", {}, svg);

  // the tray: an oval plate with a raised rim; it never moves
  const tray = solid(g), outer = oval(TA, TB), inner = oval(TA - 4, TB - 4);
  tray.sil.setAttribute("d", poly(hull(ringAt(P, outer, 0).concat(ringAt(P, outer, TH)))));
  tray.cr.setAttribute("d", open(ringAt(P, run(inner, front), TH)));

  // cup -1 stands on the left of the screen, cup 1 on the right
  const cups = [-1, 1].map((side) => ({ side, el: solid(g), s: tween(side * apart), drawn: NaN }));
  function draw(c, s) {
    if (s === c.drawn) return;
    c.drawn = s;
    const cx = s * DX + FWD * NX, cy = s * DY + FWD * NY, top = ring(cx, cy, TOP);
    c.el.sil.setAttribute("d", poly(hull(ringAt(P, ring(cx, cy, FOOT), TH).concat(ringAt(P, top, TH + CH)))));
    // the lip's near half closes the opening, so the cup reads as open
    c.el.cr.setAttribute("d", open(ringAt(P, run(top, front), TH + CH)));
  }
  const L = register(stage, (_dt, now) => {
    let moving = false;
    for (const c of cups) { draw(c, tval(c.s, now)); if (!tdone(c.s, now)) moving = true; }
    return moving;
  });
  bag.add(L.unregister);

  let act = 0;
  function setActive(a, first) {
    if (a === act) return;
    act = a;
    const now = performance.now();
    for (const c of cups) {
      const to = a ? c.side * MEET : c.side * apart;
      tset(c.s, to, now, c.side === first ? 0 : STEP);
      c.el.sil.classList.toggle("hi", a ? true : c.side < 0);
    }
    read.textContent = a ? "pair · 0" : "rest";
    L.wake();
  }
  // the hit test reads the tray, which never moves (rule 01)
  const centre = P(0, 0, TH)[0];
  function move([x, y]) {
    const [wx, wy] = unproj(C, x, y, TH), a = wx * DX + wy * DY, b = wx * NX + wy * NY;
    if (Math.hypot(a / (TA + 8), b / (TB + 30)) > 1) return setActive(0, 0);
    setActive(1, x < centre ? -1 : 1);
  }
  cups.forEach((c) => c.el.sil.classList.toggle("hi", c.side < 0));
  read.textContent = "rest";
  bag.add(pointer(stage, { move, leave: () => setActive(0, 0) }));
  bag.add(() => svg.replaceChildren());

  return {
    set: (v) => {
      apart = v;
      if (!act) { const now = performance.now(); cups.forEach((c) => tset(c.s, c.side * apart, now, 0)); L.wake(); }
    },
    destroy: bag.dispose,
  };
}

hairline({
  name: "love",
  means: "Two tea cups on an oval tray: the pointer over the tray slides them together until the rims almost touch.",
  rules: [1, 2, 4, 8],
  range: [26, 36, 46],
  mount,
});
