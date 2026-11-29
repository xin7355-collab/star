/**
 * Welcome, nothing entered yet: a small telescope on a tripod under six faint
 * stars. The star nearest the pointer swells and the telescope swings to it;
 * the stars beside it swell less, staggered outwards. The sky holds nothing of
 * yours yet: at rest the telescope holds the bright edge and every star is
 * faint. The slider is how far the chosen star swells, in world units.
 */
const { Cam, fit, hull, poly, proj, rad, seg, solid, mk, place, tween, tset, tval, tdone, register, pointer, disposer } = HL;

// stars across the screen (along D) and up: s, height, a little depth
const STARS = [[-74, 118, 6], [-46, 150, -4], [-16, 128, 4], [14, 158, -6], [44, 124, 2], [72, 146, -2]];
const D = [Math.SQRT1_2, -Math.SQRT1_2], NR = [Math.SQRT1_2, Math.SQRT1_2];
const M = [0, 0, 66], REAR = 20, FRONTL = 38, RR = 5.5, RF = 8.5, LEGR = 30, STEP = 40, DOT = 3;
const FEET = [100, 220, 340].map((a) => [LEGR * Math.cos(rad(a)), LEGR * Math.sin(rad(a)), 0]);
const star = ([s, h, d]) => [s * D[0] + d * NR[0], s * D[1] + d * NR[1], h];
// toward the viewer: a point moved this way keeps its place on screen
const VIEW = [0.5773, 0.5773, 0.4714];

/** The tube's two end rings for an aim (az, el), in world points. */
function tube(az, el) {
  const d = [Math.cos(el) * Math.cos(az), Math.cos(el) * Math.sin(az), Math.sin(el)];
  const e1 = [-Math.sin(az), Math.cos(az), 0], e2 = [-Math.sin(el) * Math.cos(az), -Math.sin(el) * Math.sin(az), Math.cos(el)];
  const ringAt = (k, r) => {
    const c = [M[0] + d[0] * k, M[1] + d[1] * k, M[2] + d[2] * k], out = [];
    for (let i = 0; i < 40; i++) {
      const t = (i / 40) * Math.PI * 2, a = Math.cos(t) * r, b = Math.sin(t) * r;
      out.push([c[0] + e1[0] * a + e2[0] * b, c[1] + e1[1] * a + e2[1] * b, c[2] + e1[2] * a + e2[2] * b]);
    }
    return out;
  };
  return { rear: ringAt(-REAR, RR), front: ringAt(FRONTL, RF), lens: ringAt(FRONTL, RF - 2), eye: ringAt(-REAR, RR - 1.5), d };
}
const aimAt = (p) => { const v = [p[0] - M[0], p[1] - M[1], p[2] - M[2]], l = Math.hypot(...v); return [Math.atan2(v[1], v[0]), Math.asin(v[2] / l)]; };

function mount({ stage, svg, read }, value) {
  const bag = disposer();
  let swell = value;
  const C = Cam(45, 0.5, 1.95);
  const REST = aimAt(star([28, 140, 0]));
  const ext = [...FEET, ...STARS.map(star).map((p) => [p[0], p[1], p[2] + 9])];
  for (const a of [REST, ...STARS.map((s) => aimAt(star(s)))]) { const t = tube(a[0], a[1]); ext.push(...t.rear, ...t.front); }
  fit(C, ext, 200, 160);
  const P = proj(C), pts = (list) => list.map((p) => P(p[0], p[1], p[2]));
  const g = mk("g", {}, svg);

  const stars = STARS.map((s) => { const c = mk("circle", { r: DOT, class: "dot off" }, g); place(c, P(...star(s))); return { c, r: tween(DOT) }; });
  // the legs first: the tube always rides above them, so no leg ever crosses it
  mk("path", { d: FEET.map((f) => seg(P(M[0], M[1], M[2] - 8), P(...f))).join(""), class: "nf sil" }, g);
  const head = solid(g);
  head.sil.setAttribute("d", poly(hull(pts([[-4, -4, M[2] - 10], [4, 4, M[2] - 10], [4, -4, M[2] - 10], [-4, 4, M[2] - 10], [-4, -4, M[2] - 2], [4, 4, M[2] - 2], [4, -4, M[2] - 2], [-4, 4, M[2] - 2]]))));
  const body = solid(g);
  const az = tween(REST[0]), el = tween(REST[1]);
  let da = NaN, de = NaN;
  function drawTube(a, e) {
    if (a === da && e === de) return;
    da = a;
    de = e;
    const t = tube(a, e), facing = t.d[0] * VIEW[0] + t.d[1] * VIEW[1] + t.d[2] * VIEW[2] > 0;
    body.sil.setAttribute("d", poly(hull(pts(t.rear.concat(t.front)))));
    // the end that faces the viewer shows its glass: the lens, or the eyepiece
    body.cr.setAttribute("d", poly(pts(facing ? t.lens : t.eye)));
  }
  const L = register(stage, (_dt, now) => {
    let moving = !tdone(az, now) || !tdone(el, now);
    drawTube(tval(az, now), tval(el, now));
    for (const s of stars) { s.c.setAttribute("r", tval(s.r, now).toFixed(2)); if (!tdone(s.r, now)) moving = true; }
    return moving;
  });
  bag.add(L.unregister);

  let act = -2;
  function choose(a) {
    if (a === act) return;
    const now = performance.now(), from = a >= 0 ? a : act;
    act = a;
    const aim = a < 0 ? REST : aimAt(star(STARS[a]));
    tset(az, aim[0], now, 0);
    tset(el, aim[1], now, 0);
    stars.forEach((s, i) => {
      const d = Math.abs(i - from);
      tset(s.r, a < 0 ? DOT : i === a ? DOT + swell : d === 1 ? DOT + swell * 0.45 : DOT, now, d * STEP);
      s.c.setAttribute("class", a < 0 ? "dot off" : i === a ? "dot" : d === 1 ? "dot m" : "dot off");
    });
    body.sil.classList.toggle("hi", a < 0);
    read.textContent = a < 0 ? "rest" : `star ${a + 1} · 0`;
    L.wake();
  }
  // each star's place on screen never moves; the pick reads those (rule 01)
  const at = STARS.map((s) => P(...star(s)));
  const nearest = ([x, y]) => at.reduce((b, p, i) => (Math.hypot(p[0] - x, p[1] - y) < Math.hypot(at[b][0] - x, at[b][1] - y) ? i : b), 0);
  choose(-1);
  bag.add(pointer(stage, { move: (p) => choose(nearest(p)), leave: () => choose(-1) }));
  bag.add(() => svg.replaceChildren());

  return {
    set: (v) => { swell = v; const a = act; act = -2; choose(a); },
    destroy: bag.dispose,
  };
}

hairline({
  name: "welcome",
  means: "A small telescope under six faint stars: the star nearest the pointer swells and the telescope swings to it.",
  rules: [1, 2, 4, 8],
  range: [2.4, 3.4, 4.6],
  mount,
});
