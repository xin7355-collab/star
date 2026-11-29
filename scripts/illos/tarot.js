/**
 * Tarot, before a draw: seven cards face down, fanned upright as in a hand.
 * The card nearest the pointer slides up out of the fan as if about to be
 * drawn, and the cards beside it slide less, staggered outwards. Nothing has
 * been drawn: every back is the same, and at rest the middle card holds the
 * bright edge. The slider is the slide, in world units.
 */
const { Cam, fit, poly, proj, rad, rrect, solid, mk, tween, tset, tval, tdone, register, pointer, disposer } = HL;

const N = 7, W = 34, H = 58, R0 = 4, SPREAD = 52, GAP = 1.2, STEP = 40, SLIDEMAX = 28, MID = 3;
// the fan stands in the plane facing the viewer: D runs across the screen, Z up, and each card sits a hair nearer than the last
const D = [Math.SQRT1_2, -Math.SQRT1_2, 0], NEAR = [Math.SQRT1_2, Math.SQRT1_2, 0];
const PHI = Array.from({ length: N }, (_, i) => rad(((i - (N - 1) / 2) / ((N - 1) / 2)) * SPREAD));

/** World point of card i at (u across, v along its axis), slid out by s. */
function at(i, u, v, s) {
  const c = Math.cos(PHI[i]), sn = Math.sin(PHI[i]), r = v + R0 + s, k = i * GAP;
  // along the axis: up and out; across: perpendicular to it in the same plane
  return [D[0] * (sn * r + c * u) + NEAR[0] * k, D[1] * (sn * r + c * u) + NEAR[1] * k, c * r - sn * u];
}

function mount({ stage, svg, read }, value) {
  const bag = disposer();
  let slide = value;
  const C = Cam(45, 0.5, 2.25);
  const face = rrect(-W / 2, 0, W / 2, H, 4, 4), back = rrect(-W / 2 + 3.2, 3.2, W / 2 - 3.2, H - 3.2, 1.6, 3);
  const ext = [];
  for (let i = 0; i < N; i++) for (const s of [0, SLIDEMAX]) for (const q of face) ext.push(at(i, q.u, q.v, s));
  fit(C, ext, 200, 160);
  const P = proj(C);
  const pts = (ring, i, s) => ring.map((q) => { const w = at(i, q.u, q.v, s); return P(w[0], w[1], w[2]); });
  const g = mk("g", {}, svg);

  // left to right, each card a hair nearer than the one before
  const cards = Array.from({ length: N }, () => ({ el: solid(g), s: tween(0), drawn: NaN }));
  function draw(i, s) {
    const o = cards[i];
    if (s === o.drawn) return;
    o.drawn = s;
    o.el.sil.setAttribute("d", poly(pts(face, i, s)));
    // the back's border: every card shows the same back, so none is known yet
    o.el.cr.setAttribute("d", poly(pts(back, i, s)));
  }
  const L = register(stage, (_dt, now) => {
    let moving = false;
    cards.forEach((o, i) => { draw(i, tval(o.s, now)); if (!tdone(o.s, now)) moving = true; });
    return moving;
  });
  bag.add(L.unregister);

  let act = -2;
  function choose(a) {
    if (a === act) return;
    const now = performance.now(), from = a >= 0 ? a : act;
    act = a;
    cards.forEach((o, i) => {
      const d = Math.abs(i - from);
      tset(o.s, a < 0 ? 0 : i === a ? slide : d === 1 ? slide * 0.35 : 0, now, d * STEP);
      o.el.sil.classList.toggle("hi", i === (a < 0 ? MID : a));
    });
    read.textContent = a < 0 ? "rest" : `card ${a + 1}`;
    L.wake();
  }
  // the pick reads the angle about the pivot on screen, against the cards' rest axes (rule 01)
  const pv = P(...at(MID, 0, -R0, 0));
  const axis = PHI.map((_, i) => { const t = P(...at(i, 0, H / 2, 0)); return Math.atan2(t[0] - pv[0], pv[1] - t[1]); });
  function move([x, y]) {
    if (y > pv[1] + 12) return choose(-1);
    const ang = Math.atan2(x - pv[0], pv[1] - y);
    choose(axis.reduce((b, v, i) => (Math.abs(v - ang) < Math.abs(axis[b] - ang) ? i : b), 0));
  }
  choose(-1);
  bag.add(pointer(stage, { move, leave: () => choose(-1) }));
  bag.add(() => svg.replaceChildren());

  return {
    set: (v) => { slide = v; const a = act; act = -2; choose(a); },
    destroy: bag.dispose,
  };
}

hairline({
  name: "tarot",
  means: "Seven cards face down, fanned upright as in a hand: the card nearest the pointer slides up as if about to be drawn.",
  rules: [1, 2, 4, 6],
  range: [12, 20, 28],
  mount,
});
