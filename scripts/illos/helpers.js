/**
 * Helpers: a plank bridge between two banks, hung on two ropes. Where the
 * pointer treads, the planks dip as under a footstep, less with distance, and
 * the planks by the banks hardly at all. At rest the far bank holds the bright
 * edge. The slider is the deepest dip, in world units.
 */
const { Cam, clamp, facing, fit, open, prism, proj, put, rrect, unproj, solid, mk, spring, stepS, register, pointer, disposer } = HL;

const N = 8, PW = 12, PG = 3.2, Y1 = 16, PT = 3, DECK = 30, BANK = 30, BW = 24, RY = 17.5;
const SPAN = N * PW + (N - 1) * PG, XA = -SPAN / 2, XB = SPAN / 2;
// planks by the banks are held short: a footstep there barely moves them
const ANCHOR = Array.from({ length: N }, (_, i) => Math.sin((Math.PI * (i + 1)) / (N + 1)));

function mount({ stage, svg, read }, value) {
  const bag = disposer();
  let depth = value;
  const C = Cam(45, 0.5, 1.85);
  const x0 = XA - 2 - BANK, x1 = XB + 2 + BANK;
  fit(C, [[x0, -BW, 0], [x1, BW, 0], [x1, -BW, 0], [x0, BW, 0], [x0, -BW, DECK], [x1, -BW, DECK], [0, BW, DECK - 26]], 200, 166);
  const P = proj(C), front = facing(C);
  const g = mk("g", {}, svg);

  const farRope = mk("path", { class: "nf lo" }, g);
  const bankA = solid(g), ringA = rrect(x0, -BW, XA - 2, BW, 5, 5);
  put(bankA, prism(P, front, ringA, ringA, 0, DECK));
  const planks = [];
  for (let i = 0; i < N; i++) {
    const px = XA + i * (PW + PG);
    planks.push({ el: solid(g), ring: rrect(px, -Y1, px + PW, Y1, 2, 3), cx: px + PW / 2, sp: spring(0), drawn: NaN });
  }
  const nearRope = mk("path", { class: "nf" }, g);
  const bankB = solid(g), ringB = rrect(XB + 2, -BW, x1, BW, 5, 5);
  put(bankB, prism(P, front, ringB, ringB, 0, DECK));

  function rope(y) {
    const pts = [P(XA - 2, y, DECK - PT / 2)];
    for (const p of planks) pts.push(P(p.cx, y, DECK - PT / 2 + p.sp.x));
    pts.push(P(XB + 2, y, DECK - PT / 2));
    return open(pts);
  }
  function draw() {
    for (const p of planks) {
      if (p.sp.x === p.drawn) continue;
      p.drawn = p.sp.x;
      put(p.el, prism(P, front, p.ring, null, DECK - PT + p.sp.x, DECK + p.sp.x));
    }
    farRope.setAttribute("d", rope(-RY));
    nearRope.setAttribute("d", rope(RY));
  }
  const L = register(stage, (dt) => {
    let moving = false;
    for (const p of planks) if (stepS(p.sp, dt)) moving = true;
    draw();
    return moving;
  });
  bag.add(L.unregister);

  let at = -2;
  function tread(pos) {
    planks.forEach((p, i) => {
      p.sp.t = pos === null ? 0 : -depth * ANCHOR[i] * Math.max(0, 1 - Math.abs(i - pos) / 2.6);
    });
    const a = pos === null ? -1 : clamp(Math.round(pos), 0, N - 1);
    if (a !== at) {
      at = a;
      planks.forEach((p, i) => p.el.sil.classList.toggle("hi", i === a));
      bankB.sil.classList.toggle("hi", a < 0);
      read.textContent = a < 0 ? "rest" : `plank ${a + 1}`;
    }
    L.wake();
  }
  let last = null;
  // the hit test reads the deck at rest height, which never moves (rule 01)
  function move([x, y]) {
    const [wx, wy] = unproj(C, x, y, DECK);
    last = Math.abs(wy) > BW + 12 || wx < XA - 14 || wx > XB + 14 ? null : (wx - XA - PW / 2) / (PW + PG);
    tread(last);
  }
  tread(null);
  bag.add(pointer(stage, { move, leave: () => { last = null; tread(null); } }));
  bag.add(() => svg.replaceChildren());

  return {
    set: (v) => { depth = v; tread(last); },
    destroy: bag.dispose,
  };
}

hairline({
  name: "helpers",
  means: "A plank bridge between two banks: where the pointer treads the planks dip as under a footstep, less with distance.",
  rules: [1, 3, 4, 8],
  range: [6, 12, 18],
  mount,
});
