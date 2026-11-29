/**
 * Study: five books in a loose stack, each turned a little. The book at the
 * pointer's height slides out along its spine as if pulled from the pile, and
 * the books above and below it slide less, staggered outwards. At rest the top
 * book holds the bright edge. The slider is the pull, in world units.
 */
const { Cam, facing, fit, hull, open, poly, proj, rad, ringAt, rrect, run, solid, mk, tween, tset, tval, tdone, register, pointer, disposer } = HL;

// bottom to top: length, width, thickness, turn in degrees, offset x, offset y
const BOOKS = [[80, 54, 12, 0, 0, 0], [70, 48, 10, 7, 3, -3], [74, 50, 9, -4, -3, 2], [64, 44, 13, 9, 2, 0], [68, 46, 9, -5, 0, 2]];
const COVER = 2, STEP = 45, PULLMAX = 34;
const turn = (ring, th, dx, dy) => {
  const c = Math.cos(th), s = Math.sin(th);
  return ring.map((q) => ({ u: q.u * c - q.v * s + dx, v: q.u * s + q.v * c + dy, nu: q.nu * c - q.nv * s, nv: q.nu * s + q.nv * c }));
};

function mount({ stage, svg, read }, value) {
  const bag = disposer();
  let pull = value;
  const C = Cam(45, 0.5, 2.35);
  let z = 0;
  const books = BOOKS.map(([w, d, t, deg, ox, oy]) => {
    const b = { base: rrect(-w / 2, -d / 2, w / 2, d / 2, 3, 3), th: rad(deg), ox, oy, z0: z, z1: z + t, s: tween(0), drawn: NaN };
    z += t;
    return b;
  });
  const ext = [];
  for (const b of books) for (const s of [0, PULLMAX]) for (const q of turn(b.base, b.th, b.ox + s * Math.cos(b.th), b.oy + s * Math.sin(b.th))) ext.push([q.u, q.v, b.z0], [q.u, q.v, b.z1]);
  fit(C, ext, 200, 164);
  const P = proj(C), front = facing(C);
  const g = mk("g", {}, svg);
  // bottom to top, so each book covers the one it lies on
  for (const b of books) b.el = solid(g);
  const top = books.length - 1;

  function draw(b, s) {
    if (s === b.drawn) return;
    b.drawn = s;
    const ring = turn(b.base, b.th, b.ox + s * Math.cos(b.th), b.oy + s * Math.sin(b.th));
    b.el.sil.setAttribute("d", poly(hull(ringAt(P, ring, b.z0).concat(ringAt(P, ring, b.z1)))));
    // the cover's edge over the page block: one crease along the near sides
    b.el.cr.setAttribute("d", open(ringAt(P, run(ring, front), b.z1 - COVER)));
  }
  const L = register(stage, (_dt, now) => {
    let moving = false;
    for (const b of books) { draw(b, tval(b.s, now)); if (!tdone(b.s, now)) moving = true; }
    return moving;
  });
  bag.add(L.unregister);

  let act = -2;
  function choose(a) {
    if (a === act) return;
    const now = performance.now(), from = a >= 0 ? a : act;
    act = a;
    books.forEach((b, i) => {
      const d = Math.abs(i - from);
      tset(b.s, a < 0 ? 0 : i === a ? pull : d === 1 ? pull * 0.3 : 0, now, d * STEP);
      b.el.sil.classList.toggle("hi", i === (a < 0 ? top : a));
    });
    read.textContent = a < 0 ? "rest" : `book ${books.length - a}`;
    L.wake();
  }
  // each book's middle on screen at rest: the pick never reads a moving book (rule 01)
  const cy = books.map((b) => P(b.ox, b.oy, (b.z0 + b.z1) / 2)[1]);
  const span = [P(-60, 40, 0)[0], P(60, -40, 0)[0]];
  function move([x, y]) {
    if (x < span[0] - 20 || x > span[1] + 20) return choose(-1);
    choose(cy.reduce((best, v, i) => (Math.abs(v - y) < Math.abs(cy[best] - y) ? i : best), 0));
  }
  choose(-1);
  bag.add(pointer(stage, { move, leave: () => choose(-1) }));
  bag.add(() => svg.replaceChildren());

  return {
    set: (v) => { pull = v; const a = act; act = -2; choose(a); },
    destroy: bag.dispose,
  };
}

hairline({
  name: "study",
  means: "Five books in a loose stack: the book at the pointer's height slides out as if pulled, and the books next to it slide less.",
  rules: [1, 2, 4, 6],
  range: [12, 22, 34],
  mount,
});
