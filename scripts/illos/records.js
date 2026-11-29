/**
 * Records, none kept yet: an index box holding four tabbed dividers and no
 * cards. The divider nearest the pointer stands up and lifts; the ones in front
 * of it lean forward and the ones behind lean back, staggered outwards, as when
 * a box is thumbed open at a tab. Behind every tab is nothing: the read-out
 * names the tab and its count, 0. At rest the front divider holds the bright
 * edge. The slider is how far the dividers lean, in degrees.
 */
const { Cam, fillet, fit, hull, open, poly, proj, rad, ringAt, rrect, run, facing, mk, tween, tset, tval, tdone, register, pointer, disposer } = HL;

const N = 4, W = 74, H = 34, TW = 22, TH = 9, G = 17, TK = 1.4, STEP = 45, FRONT = N - 1;
const REST = -12, LIFT = 9, LEANMAX = 34;
const X0 = -6, X1 = W + 6, Y0 = -10, Y1 = (N - 1) * G + 14, WH = 18, WR = 6, WT = 2.4;
const TABS = [4, 26, 48, 26];
/** A run of points ordered left to right on screen. */
const LR = (pts) => (pts[0][0] <= pts[pts.length - 1][0] ? pts : pts.slice().reverse());

function mount({ stage, svg, read }, value) {
  const bag = disposer();
  let lean = value;
  const C = Cam(45, 0.5, 2.3);
  fit(C, [[X0, Y0, 0], [X1, Y1, 0], [X1, Y0, 0], [X0, Y1, 0], [X0, Y0 - 12, H + TH + LIFT], [X1, Y1 + 8, H + TH], [X0, Y1 + 14, 24]], 200, 166);
  const P = proj(C), front = facing(C);
  const outer = rrect(X0, Y0, X1, Y1, WR, 6), inner = rrect(X0 + WT, Y0 + WT, X1 - WT, Y1 - WT, WR - WT, 6);
  const g = mk("g", {}, svg);

  // the box's far half, painted before the dividers
  mk("path", { d: poly(hull(ringAt(P, outer, 0).concat(ringAt(P, outer, WH)))), class: "sil" }, g);
  mk("path", { d: poly(ringAt(P, inner, WH)), class: "nf" }, g);
  mk("path", { d: open(ringAt(P, run(inner, (q) => !front(q)), 2.5)), class: "nf lo" }, g);

  const dividers = Array.from({ length: N }, (_, i) => {
    const t0 = TABS[i];
    const shape = fillet([[0, 0], [W, 0], [W, H], [t0 + TW, H], [t0 + TW, H + TH], [t0, H + TH], [t0, H], [0, H]], [1, 1, 3, 1.8, 2.6, 2.6, 1.8, 3]);
    const grp = mk("g", {}, g);
    return { shape, back: mk("path", { class: "lo" }, grp), face: mk("path", { class: "sil" }, grp), a: tween(REST), z: tween(0), th: NaN, lift: NaN };
  });

  // the box's near half: one opaque piece from the rim down to the floor, over the dividers' feet
  const iF = LR(ringAt(P, run(inner, front), WH)), oT = LR(ringAt(P, run(outer, front), WH)), oB = LR(ringAt(P, run(outer, front), 0));
  mk("path", { d: poly([...iF, oT[oT.length - 1], ...oB.slice().reverse(), oT[0]]), class: "fo" }, g);
  mk("path", { d: open(oT), class: "nf lo" }, g);
  mk("path", { d: open(iF), class: "nf" }, g);
  mk("path", { d: open([oT[0], ...oB, oT[oT.length - 1]]), class: "nf sil" }, g);

  function draw(i, th, lift) {
    const o = dividers[i];
    if (th === o.th && lift === o.lift) return;
    o.th = th;
    o.lift = lift;
    const yb = 6 + i * G, s = Math.sin(rad(th)), c = Math.cos(rad(th));
    const w = (u, v) => P(u, yb + v * s, v * c + lift), wb = (u, v) => P(u, yb + v * s - TK * c, v * c + TK * s + lift);
    o.back.setAttribute("d", poly(o.shape.map((p) => wb(p[0], p[1]))));
    o.face.setAttribute("d", poly(o.shape.map((p) => w(p[0], p[1]))));
  }
  const L = register(stage, (_dt, now) => {
    let moving = false;
    dividers.forEach((o, i) => { draw(i, tval(o.a, now), tval(o.z, now)); if (!tdone(o.a, now) || !tdone(o.z, now)) moving = true; });
    return moving;
  });
  bag.add(L.unregister);

  let act = -2;
  function choose(a) {
    if (a === act) return;
    const now = performance.now(), from = a >= 0 ? a : act;
    act = a;
    dividers.forEach((o, i) => {
      const delay = Math.abs(i - from) * STEP;
      tset(o.a, a < 0 ? REST : i === a ? 0 : i > a ? lean : -lean * 0.8, now, delay);
      tset(o.z, a >= 0 && i === a ? LIFT : 0, now, delay);
      o.face.classList.toggle("hi", i === (a < 0 ? FRONT : a));
    });
    read.textContent = a < 0 ? "rest" : `tab ${a + 1} · 0`;
    L.wake();
  }
  // each divider's top edge at rest on screen: the pick never reads a leaning divider (rule 01)
  const tops = dividers.map((_, i) => P(W / 2, 6 + i * G + H * Math.sin(rad(REST)), H * Math.cos(rad(REST))));
  function move([x, y]) {
    const d = tops.map((t) => Math.hypot((t[0] - x) * 0.35, t[1] - y));
    const a = d.reduce((b, v, i) => (v < d[b] ? i : b), 0);
    choose(d[a] > 70 ? -1 : a);
  }
  choose(-1);
  bag.add(pointer(stage, { move, leave: () => choose(-1) }));
  bag.add(() => svg.replaceChildren());

  return {
    set: (v) => { lean = v; const a = act; act = -2; choose(a); },
    destroy: bag.dispose,
  };
}

hairline({
  name: "records",
  means: "An index box with four tabbed dividers and no cards: the divider at the pointer stands up, those in front lean forward.",
  rules: [1, 2, 4, 6],
  range: [14, 24, 34],
  mount,
});
