/**
 * Home: three houses of different sizes in a row, gable roofs on rounded
 * bodies. The house nearest the pointer lifts its roof as if to look inside,
 * and the houses beside it lift theirs less, staggered outwards. At rest the
 * big house's roof holds the bright edge. The slider is the lift, in world units.
 */
const { Cam, facing, fit, hull, open, poly, prism, proj, put, rrect, seg, solid, mk, tween, tset, tval, tdone, register, pointer, disposer } = HL;

// x0, x1, centre y, half depth, wall height, roof height
const HOUSES = [[-76, -50, -8, 13, 22, 16], [-34, 2, 0, 17, 28, 22], [16, 38, 10, 12, 18, 15]];
const EAVE = 2, STEP = 45, LIFTMAX = 22, BIG = 1;

function mount({ stage, svg, read }, value) {
  const bag = disposer();
  let lift = value;
  const C = Cam(45, 0.5, 2.25);
  const ext = [];
  for (const [x0, x1, cy, hy, h, rh] of HOUSES) {
    ext.push([x0 - EAVE, cy - hy - EAVE, 0], [x1 + EAVE, cy + hy + EAVE, 0], [x1 + EAVE, cy - hy - EAVE, 0], [x0 - EAVE, cy + hy + EAVE, 0]);
    ext.push([x0 - EAVE, cy, h + rh + LIFTMAX], [x1 + EAVE, cy, h + rh + LIFTMAX]);
  }
  fit(C, ext, 200, 168);
  const P = proj(C), front = facing(C);
  const g = mk("g", {}, svg);

  // back to front along x: each house's body, then its roof
  const houses = HOUSES.map(([x0, x1, cy, hy, h, rh]) => {
    const body = solid(g), ring = rrect(x0, cy - hy, x1, cy + hy, 3, 4);
    // the crease is the wall's top edge, hidden under the eaves until the roof lifts
    put(body, prism(P, front, ring, ring, 0, h));
    return { x0, x1, cy, hy, h, rh, roof: solid(g), z: tween(0), drawn: NaN };
  });
  function drawRoof(o, z) {
    if (z === o.drawn) return;
    o.drawn = z;
    const a = o.x0 - EAVE, b = o.x1 + EAVE, y0 = o.cy - o.hy - EAVE, y1 = o.cy + o.hy + EAVE, e = o.h + z, t = o.h + o.rh + z;
    const pts = [P(a, y0, e), P(b, y0, e), P(b, y1, e), P(a, y1, e), P(a, o.cy, t), P(b, o.cy, t)];
    o.roof.sil.setAttribute("d", poly(hull(pts)));
    // the ridge, down the near gable to the front eave, and the gable's foot: the gable reads as a triangle
    o.roof.cr.setAttribute("d", open([P(a, o.cy, t), P(b, o.cy, t), P(b, y1, e)]) + seg(P(b, y1, e), P(b, y0, e)));
  }
  const L = register(stage, (_dt, now) => {
    let moving = false;
    for (const o of houses) { drawRoof(o, tval(o.z, now)); if (!tdone(o.z, now)) moving = true; }
    return moving;
  });
  bag.add(L.unregister);

  let act = -2;
  function choose(a) {
    if (a === act) return;
    const now = performance.now(), from = a >= 0 ? a : act;
    act = a;
    houses.forEach((o, i) => {
      const d = Math.abs(i - from);
      tset(o.z, a < 0 ? 0 : i === a ? lift : d === 1 ? lift * 0.35 : 0, now, d * STEP);
      o.roof.sil.classList.toggle("hi", i === (a < 0 ? BIG : a));
    });
    read.textContent = a < 0 ? "rest" : `house ${a + 1}`;
    L.wake();
  }
  // each house's centre on screen at rest: the pick never reads a moving roof (rule 01)
  const cx = houses.map((o) => P((o.x0 + o.x1) / 2, o.cy, 0)[0]);
  const nearest = (sx) => cx.reduce((b, x, i) => (Math.abs(x - sx) < Math.abs(cx[b] - sx) ? i : b), 0);
  choose(-1);
  bag.add(pointer(stage, { move: (p) => choose(nearest(p[0])), leave: () => choose(-1) }));
  bag.add(() => svg.replaceChildren());

  return {
    set: (v) => { lift = v; const a = act; act = -2; choose(a); },
    destroy: bag.dispose,
  };
}

hairline({
  name: "home",
  means: "Three houses in a row: the house nearest the pointer lifts its roof as if to look inside, and the houses beside it lift theirs less.",
  rules: [1, 2, 4, 9],
  range: [8, 14, 22],
  mount,
});
