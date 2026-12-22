/* Solid shapes for the 3D view and for CAD. Lengths are in millimetres, x along the flow, y up.
   A solid is either a round sweep (rings) or a flat outline pushed sideways (outline). */
const Solid = (() => {
  const { sin, cos, sqrt, PI, hypot } = Math, W = Math.SQRT1_2;

  // ---------- S-duct ----------
  /* Rings from the lip to the engine face. Both sides of the lip are quarter ellipses that meet at the highlight,
     the foremost edge. cr is highlight area over throat area, li and lo the length over depth of the inside and
     outside ellipse, dh the highlight diameter over the cowl's largest diameter. */
  function lipShape(D, wall, { cr, li, lo, dh }) {
    const rt = D / 2, rc = rt * sqrt(cr), R = Math.max(rc / dh, rc + wall), b = rc - rt, d = R - rc, a = li * b, e = lo * d;
    return { rt, rc, R, b, a, d, e, inside: b * b / a, outside: d * d / e }; // inside and outside are nose radii
  }
  function ductRings(shape, D, wall, lip) {
    const { rt, rc, R, b, a, d, e } = lipShape(D, wall, lip), inner = [], outer = [], n = 24, end = -a + e;
    for (let i = 0; i < n; i++) { const f = PI / 2 * i / n; inner.push({ x: -a * cos(f), y: 0, a: 0, r: rt + b * (1 - sin(f)) }); }
    // About 80 rings, closer together halfway along, where two arcs meet and the curvature jumps
    const last = shape.length - 1, step = Math.max(1, Math.round(last / 80)), near = i => { const d = Math.abs(i - last / 2); return d < step && (d & (d - 1)) === 0; };
    const duct = shape.filter((_, i) => i % step === 0 || i === last || near(i)).map(p => ({ x: p.x * D, y: p.y * D, a: p.a, r: p.r * D, s: p.s, l: p.s * D })); // l is the length along the duct
    inner.push(...duct);
    // Behind the throat the outside follows the duct, so a long lip bends with it
    const on = x => { if (x <= 0) return { x, y: 0, a: 0 }; const k = Math.max(1, shape.findIndex(p => p.s * D >= x)), p = shape[k - 1], q = shape[k], u = (x / D - p.s) / (q.s - p.s); return { l: x, x: (p.x + (q.x - p.x) * u) * D, y: (p.y + (q.y - p.y) * u) * D, a: p.a + (q.a - p.a) * u }; };
    // The cowl is never thinner than the wall. A ring sits exactly at the throat, where the lip can be split from the duct
    const under = x => { let k = 0; while (k < last && shape[k].s * D < x) k++; return x > 0 ? shape[k].r * D + wall : 0; }, f0 = e > a ? Math.acos(1 - a / e) : PI / 2, lean = f0 < PI / 2 - 1e-6 ? [...Array.from({ length: n / 2 }, (_, i) => f0 * 2 * i / n), ...Array.from({ length: n + 1 }, (_, i) => f0 + (PI / 2 - f0) * i / n)] : Array.from({ length: n + 1 }, (_, i) => PI / 2 * i / n);
    lean.forEach((f, i) => { const x = f === f0 && e > a ? 0 : -a + e * (1 - cos(f)); outer.push({ ...on(x), r: Math.max(rc + d * sin(f), under(x)) }); });
    const start = Math.max(end, 0), R2 = Math.max(R, under(start)), edge = lean.length - 1, fade = Math.max(D, 3 * (R2 - rt - wall)), ease = u => u <= 0 ? 1 : u >= 1 ? 0 : 1 - u * u * (3 - 2 * u);
    if (end < 0) { const m = end < -D * .02 ? 4 : 1; for (let i = 1; i <= m; i++) outer.push({ x: end * (1 - i / m) || 0, y: 0, a: 0, r: R }); }
    outer.push(...duct.filter(q => q.s * D > start + D * .03).map(q => { const u = ease((q.s * D - start) / fade); return { ...q, r: Math.max(q.r + wall, R2 * u + (q.r + wall) * (1 - u)) }; }));
    return { inner, outer, lip: n, edge }; // ring number lip ends the lip inside, ring number edge outside // ring number n ends the lip on both sides
  }

  // ---------- flat-sided inlets ----------
  /* Outlines of a ramp inlet, counterclockwise. H is the capture height. */
  function rampOutlines(geo, mode, H, wall, { edge, wedge }) {
    const m = p => [p[0] * H, p[1] * H], up = mode === 'ramjet' ? Math.atan2(geo.shoulder[1] - geo.corners.at(-1)[1], geo.shoulder[0] - geo.corners.at(-1)[0]) : 0;
    const run = 4 * geo.throat * H, go = (p, d, a = up) => [p[0] + d * cos(a), p[1] + d * sin(a)], F = m(geo.shoulder), L = m(geo.lip);
    const floorEnd = go(F, run), roofEnd = mode === 'ramjet' ? go(L, run) : [Math.max(floorEnd[0], L[0] + run), L[1]]; if (mode !== 'ramjet') floorEnd[0] = roofEnd[0];
    // The cowl starts as a blunt edge and thickens at the wedge angle until it reaches the wall thickness
    const lift = (p, t) => [p[0] - t * sin(up), p[1] + t * cos(up)], t0 = Math.min(edge, wall * .9), len = hypot(roofEnd[0] - L[0], roofEnd[1] - L[1]), full = (wall - t0) / Math.tan(wedge * PI / 180), corners = geo.corners.map(m);
    const top = [full < len ? lift(roofEnd, wall) : lift(roofEnd, t0 + len * Math.tan(wedge * PI / 180)), ...(full < len ? [lift(go(L, full), wall)] : []), ...(t0 > 0 ? [lift(L, t0)] : [])];
    return { ramp: [[0, 0], [floorEnd[0], 0], floorEnd, F, ...corners.slice(1).reverse()], cowl: [L, roofEnd, ...top], air: [...corners, F, floorEnd, roofEnd, L],
      side: [[0, 0], [floorEnd[0], 0], floorEnd, ...(mode === 'ramjet' ? [roofEnd] : []), ...top, L].filter((p, i, q) => !i || hypot(p[0] - q[i - 1][0], p[1] - q[i - 1][1]) > 1e-9) };
  }

  // ---------- triangles ----------
  const area2 = q => q.reduce((s, p, i) => { const n = q[(i + 1) % q.length]; return s + p[0] * n[1] - n[0] * p[1]; }, 0);
  function ears(q) { // triangulates a simple polygon by ear clipping
    const same = (a, b) => a[0] === b[0] && a[1] === b[1], id = q.map((_, i) => i), out = [], cr = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    while (id.length > 3) {
      let best = -1, wide = -Infinity;
      for (let i = 0; i < id.length; i++) {
        const [a, b, c] = [id.at(i - 1), id[i], id[(i + 1) % id.length]], k = cr(q[a], q[b], q[c]);
        if (k <= 0 || id.some(j => j !== a && j !== b && j !== c && !same(q[j], q[a]) && !same(q[j], q[b]) && !same(q[j], q[c]) && cr(q[a], q[b], q[j]) >= 0 && cr(q[b], q[c], q[j]) >= 0 && cr(q[c], q[a], q[j]) >= 0)) continue;
        const f = k / Math.max(hypot(q[a][0] - q[c][0], q[a][1] - q[c][1]) ** 2, 1e-9); if (f > wide) { wide = f; best = i; }
      }
      if (best < 0) best = 0;
      out.push([id.at(best - 1), id[best], id[(best + 1) % id.length]]); id.splice(best, 1);
    }
    out.push(id); return out;
  }
  const SEG = 96;
  const at = (g, k) => { const f = 2 * PI * k / SEG, c = cos(f), y = g.r * c; return [g.x - y * sin(g.a), g.y + y * cos(g.a), g.r * sin(f)]; };
  /* Triangles of a tube. flip turns it inside out. */
  function tube(rings, flip) {
    const t = [];
    for (let i = 1; i < rings.length; i++) for (let k = 0; k < SEG; k++) { const a = at(rings[i - 1], k), b = at(rings[i - 1], (k + 1) % SEG), c = at(rings[i], (k + 1) % SEG), d = at(rings[i], k); t.push(...(flip ? [[a, c, b], [a, d, c]] : [[a, b, c], [a, c, d]])); }
    return t;
  }
  const disc = (g, flip) => Array.from({ length: SEG }, (_, k) => { const c = [g.x, g.y, 0], a = at(g, k), b = at(g, (k + 1) % SEG); return flip ? [c, b, a] : [c, a, b]; });
  /* A round solid is a list of ring runs, taken clockwise seen with x to the right and r up, so every face looks outward.
     A closed part joins back to its first ring. An open one starts and ends on the axis with flat caps. */
  const flat = run => run.length === 2 && run[0].x === run[1].x && run[0].y === run[1].y && run[0].a === run[1].a;
  const roundTriangles = ({ runs, closed }) => [...runs.flatMap(r => tube(r)), ...(closed ? [] : [...disc(runs[0][0], true), ...disc(runs.at(-1).at(-1))])];
  // The lip and the duct are separate faces, which keeps both exact and lets CAD select the lip on its own
  const ductWall = ({ inner, outer, lip, edge }) => ({ title: 'Inlet', closed: true, names: ['lip_outside', 'duct_outside', 'exit_rim', 'duct_inside', 'lip_inside'], runs: [outer.slice(0, edge + 1), outer.slice(edge), [outer.at(-1), inner.at(-1)], inner.slice(lip).reverse(), inner.slice(0, lip + 1).reverse()] });
  const ductAir = ({ inner, lip }) => ({ title: 'Air', names: ['lip_inside', 'duct_inside'], caps: ['inlet', 'outlet'], runs: [inner.slice(0, lip + 1), inner.slice(lip)] });

  // ---------- spike inlet ----------
  /* geo from Cone.analyse, Rc the lip radius. After the lip the passage keeps its area and turns to face the engine. */
  function spikeParts(geo, Rc, wall, { edge, wedge }) {
    const c = geo.cone * PI / 180, F = geo.foot.map(v => v * Rc), Lp = geo.lip.map(v => v * Rc), gap0 = geo.gap * Rc, area = (F[1] + Lp[1]) * gap0, turn = 2.5 * gap0, n = 24, body = [], roof = [];
    const put = (x, r, f) => { const k = cos(f), g = k > 1e-9 ? (-r + sqrt(r * r + k * area)) / k : area / (2 * r); body.push({ x, y: 0, a: 0, r }); roof.push({ x: x - g * sin(f), y: 0, a: 0, r: r + g * k }); };
    put(F[0], F[1], c);
    for (let i = 1; i <= n; i++) { const f = c * (1 - i / n); put(F[0] + turn * (sin(c) - sin(f)), F[1] + turn * (cos(f) - cos(c)), f); }
    const end = body.at(-1), more = 1.5 * gap0; for (let i = 1; i <= 4; i++) put(end.x + more * i / 4, end.r, 0);
    const tip = Math.min(.004 * Rc, 1), cone = Array.from({ length: 12 }, (_, i) => { const r = tip + (F[1] - tip) * i / 12; return { x: r / Math.tan(c), y: 0, a: 0, r }; });
    const s = [0]; roof.forEach((q, i) => { if (i) s.push(s[i - 1] + hypot(q.x - roof[i - 1].x, q.r - roof[i - 1].r)); });
    const t0 = Math.min(edge, wall * .9), skin = roof.map((q, i) => ({ ...q, r: q.r + wall - (wall - t0) * Math.exp(-s[i] * Math.tan(wedge * PI / 180) / (wall - t0)) }));
    return { spike: { title: 'Spike', runs: [[cone[0], body[0]], body], names: ['cone', 'spike_body'], caps: ['tip', 'spike_back'] }, cowl: { title: 'Cowl', closed: true, names: ['cowl_outside', 'exit_rim', 'cowl_inside', 'lip_edge'], runs: [skin, [skin.at(-1), roof.at(-1)], [...roof].reverse(), ...(t0 > 0 ? [[roof[0], skin[0]]] : [])] },
      air: { title: 'Air', closed: true, names: ['cowl_inside', 'outlet', 'spike_body', 'inlet'], runs: [roof, [roof.at(-1), body.at(-1)], [...body].reverse(), [body[0], roof[0]]] }, body, roof, skin, cone };
  }
  // ---------- flat faces ----------
  function prism(q, z0, z1) {
    if (area2(q) < 0) q = [...q].reverse();
    const t = []; for (const [a, b, c] of ears(q)) { t.push([[...q[a], z1], [...q[b], z1], [...q[c], z1]], [[...q[a], z0], [...q[c], z0], [...q[b], z0]]); }
    q.forEach((p, i) => { const n = q[(i + 1) % q.length]; t.push([[...p, z0], [...n, z0], [...n, z1]], [[...p, z0], [...n, z1], [...p, z1]]); }); return t;
  }
  const volume = t => t.reduce((s, [a, b, c]) => s + a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]), 0) / 6;

  function save(name, data, type = 'application/octet-stream') { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type })); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
  return { lipShape, ductRings, ductWall, ductAir, spikeParts, rampOutlines, roundTriangles, tube, ears, at, prism, volume, area2, flat, save, SEG };
})();
if (typeof module !== 'undefined') module.exports = Solid;
