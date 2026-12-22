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
    const { rt, rc, R, b, a, d, e } = lipShape(D, wall, lip), inner = [], outer = [], n = 16, end = -a + e;
    for (let i = 0; i < n; i++) { const f = PI / 2 * i / n; inner.push({ x: -a * cos(f), y: 0, a: 0, r: rt + b * (1 - sin(f)) }); }
    const step = Math.max(1, Math.round((shape.length - 1) / 80));
    const duct = shape.filter((_, i) => i % step === 0 || i === shape.length - 1).map(p => ({ x: p.x * D, y: p.y * D, a: p.a, r: p.r * D, s: p.s }));
    inner.push(...duct);
    // Behind the throat the outside follows the duct, so a long lip bends with it
    const on = x => { if (x <= 0) return { x, y: 0, a: 0 }; const k = Math.max(1, shape.findIndex(p => p.s * D >= x)), p = shape[k - 1], q = shape[k], u = (x / D - p.s) / (q.s - p.s); return { x: (p.x + (q.x - p.x) * u) * D, y: (p.y + (q.y - p.y) * u) * D, a: p.a + (q.a - p.a) * u }; };
    for (let i = 0; i <= n; i++) { const f = PI / 2 * i / n; outer.push({ ...on(-a + e * (1 - cos(f))), r: rc + d * sin(f) }); }
    const more = R - rt - wall, fade = Math.max(D, 3 * more), ease = u => u <= 0 ? 1 : u >= 1 ? 0 : 1 - u * u * (3 - 2 * u), start = Math.max(end, 0);
    if (end < -D * .02) for (let i = 1; i <= 4; i++) outer.push({ x: end * (1 - i / 4), y: 0, a: 0, r: R });
    outer.push(...duct.filter(q => q.s * D > start + D * .03).map(q => ({ ...q, r: Math.max(q.r + wall, q.r + wall + more * ease((q.s * D - start) / fade)) })));
    return { inner, outer, lip: n }; // ring number n ends the lip on both sides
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
    const id = q.map((_, i) => i), out = [], cr = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    while (id.length > 3) {
      let best = -1, wide = -Infinity;
      for (let i = 0; i < id.length; i++) {
        const [a, b, c] = [id.at(i - 1), id[i], id[(i + 1) % id.length]], k = cr(q[a], q[b], q[c]);
        if (k <= 0 || id.some(j => j !== a && j !== b && j !== c && cr(q[a], q[b], q[j]) >= 0 && cr(q[b], q[c], q[j]) >= 0 && cr(q[c], q[a], q[j]) >= 0)) continue;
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
  const ductWall = ({ inner, outer, lip }) => ({ title: 'Duct', closed: true, runs: [outer.slice(0, lip + 1), outer.slice(lip), [outer.at(-1), inner.at(-1)], inner.slice(lip).reverse(), inner.slice(0, lip + 1).reverse()] });
  const ductAir = ({ inner, lip }) => ({ title: 'Air', runs: [inner.slice(0, lip + 1), inner.slice(lip)] });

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
    return { spike: { title: 'Spike', runs: [[...cone, ...body]] }, cowl: { title: 'Cowl', closed: true, runs: [skin, [skin.at(-1), roof.at(-1)], [...roof].reverse(), ...(t0 > 0 ? [[roof[0], skin[0]]] : [])] },
      air: { title: 'Air', closed: true, runs: [roof, [roof.at(-1), body.at(-1)], [...body].reverse(), [body[0], roof[0]]] }, body, roof, skin, cone };
  }
  function prism(q, z0, z1) {
    if (area2(q) < 0) q = [...q].reverse();
    const t = []; for (const [a, b, c] of ears(q)) { t.push([[...q[a], z1], [...q[b], z1], [...q[c], z1]], [[...q[a], z0], [...q[c], z0], [...q[b], z0]]); }
    q.forEach((p, i) => { const n = q[(i + 1) % q.length]; t.push([[...p, z0], [...n, z0], [...n, z1]], [[...p, z0], [...n, z1], [...p, z1]]); }); return t;
  }
  const volume = t => t.reduce((s, [a, b, c]) => s + a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]), 0) / 6;

  function stl(tris) {
    const v = new DataView(new ArrayBuffer(84 + 50 * tris.length)); 'Mostly Subsonic, units are millimetres'.split('').forEach((c, i) => v.setUint8(i, c.charCodeAt())); v.setUint32(80, tris.length, true);
    tris.forEach(([a, b, c], i) => {
      const u = [0, 1, 2].map(k => b[k] - a[k]), w = [0, 1, 2].map(k => c[k] - a[k]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = hypot(...n) || 1;
      [...n.map(x => x / l), ...a, ...b, ...c].forEach((x, k) => v.setFloat32(84 + 50 * i + 4 * k, x, true));
    }); return v.buffer;
  }

  // ---------- STEP ----------
  /* Cubic B-spline through the points, so the CAD surface is smooth and not made of facets. */
  function spline(points, t) {
    const n = points.length, p = Math.min(3, n - 1), U = [...Array(p + 1).fill(0), ...Array.from({ length: n - p - 1 }, (_, j) => { let s = 0; for (let k = 1; k <= p; k++) s += t[j + k]; return s / p; }), ...Array(p + 1).fill(1)];
    const A = t.map((u, r) => {
      const row = Array(n).fill(0); if (r === n - 1) { row[n - 1] = 1; return row; }
      let k = p; while (k < n - 1 && u >= U[k + 1]) k++;
      const N = [1], L = [], Rr = []; for (let j = 1; j <= p; j++) { L[j] = u - U[k + 1 - j]; Rr[j] = U[k + j] - u; let s = 0; for (let q = 0; q < j; q++) { const x = N[q] / (Rr[q + 1] + L[j - q]); N[q] = s + Rr[q + 1] * x; s = L[j - q] * x; } N[j] = s; }
      N.forEach((v, j) => { row[k - p + j] = v; }); return row;
    }), B = points.map(q => [...q]);
    for (let c = 0; c < n; c++) { // elimination, the matrix is narrow
      let m = c; for (let r = c + 1; r < Math.min(n, c + 5); r++) if (Math.abs(A[r][c]) > Math.abs(A[m][c])) m = r; [A[c], A[m]] = [A[m], A[c]]; [B[c], B[m]] = [B[m], B[c]];
      for (let r = c + 1; r < Math.min(n, c + 5); r++) { const f = A[r][c] / A[c][c]; if (!f) continue; for (let k = c; k < Math.min(n, c + 9); k++) A[r][k] -= f * A[c][k]; B[r] = B[r].map((x, k) => x - f * B[c][k]); }
    }
    for (let r = n - 1; r >= 0; r--) { for (let k = r + 1; k < Math.min(n, r + 9); k++) if (A[r][k]) B[r] = B[r].map((x, j) => x - A[r][k] * B[k][j]); B[r] = B[r].map(x => x / A[r][r]); }
    const knots = [], mult = []; U.forEach(u => { if (knots.length && u - knots.at(-1) < 1e-12) mult[mult.length - 1]++; else { knots.push(u); mult.push(1); } });
    return { ctrl: B, degree: p, knots, mult };
  }
  function stepFile(name, build) {
    const L = [], add = s => { L.push(s); return '#' + L.length; }, num = x => { const s = x.toFixed(9).replace(/0+$/, ''); return s === '-0.' ? '0.' : s; }, list = a => '(' + a.join(',') + ')';
    const pt = p => add(`CARTESIAN_POINT('',${list(p.map(num))})`), dir = d => { const l = hypot(...d); return add(`DIRECTION('',${list(d.map(x => num(x / l)))})`); };
    const axis = (o, z, x) => add(`AXIS2_PLACEMENT_3D('',${pt(o)},${dir(z)},${dir(x)})`), vertex = p => add(`VERTEX_POINT('',${pt(p)})`), plane = (o, z, x) => add(`PLANE('',${axis(o, z, x)})`);
    const edge = (a, b, c) => add(`EDGE_CURVE('',${a},${b},${c},.T.)`), loop = es => add(`EDGE_LOOP('',${list(es.map(([e, f]) => add(`ORIENTED_EDGE('',*,*,${e},${f ? '.T.' : '.F.'})`)))})`);
    const face = (loops, surf, same) => add(`ADVANCED_FACE('',${list(loops.map((l, i) => add(`${i ? 'FACE_BOUND' : 'FACE_OUTER_BOUND'}('',${loop(l)},.T.)`)))},${surf},${same ? '.T.' : '.F.'})`);
    const solid = (title, faces) => add(`MANIFOLD_SOLID_BREP('${title}',${add(`CLOSED_SHELL('',${list(faces)})`)})`);
    const context = add("APPLICATION_CONTEXT('core data for automotive mechanical design processes')"); add(`APPLICATION_PROTOCOL_DEFINITION('international standard','automotive_design',2000,${context})`);
    const product = add(`PRODUCT('${name}','${name}','',(${add(`PRODUCT_CONTEXT('',${context},'mechanical')`)}))`); add(`PRODUCT_RELATED_PRODUCT_CATEGORY('part','',(${product}))`);
    const def = add(`PRODUCT_DEFINITION('design','',${add(`PRODUCT_DEFINITION_FORMATION('','',${product})`)},${add(`PRODUCT_DEFINITION_CONTEXT('part definition',${context},'design')`)})`), dshape = add(`PRODUCT_DEFINITION_SHAPE('','',${def})`);
    const mm = add('(LENGTH_UNIT()NAMED_UNIT(*)SI_UNIT(.MILLI.,.METRE.))'), rad = add('(NAMED_UNIT(*)PLANE_ANGLE_UNIT()SI_UNIT($,.RADIAN.))'), sr = add('(NAMED_UNIT(*)SI_UNIT($,.STERADIAN.)SOLID_ANGLE_UNIT())');
    const unc = add(`UNCERTAINTY_MEASURE_WITH_UNIT(LENGTH_MEASURE(1.E-04),${mm},'distance_accuracy_value','')`), ctx = add(`(GEOMETRIC_REPRESENTATION_CONTEXT(3)GLOBAL_UNCERTAINTY_ASSIGNED_CONTEXT((${unc}))GLOBAL_UNIT_ASSIGNED_CONTEXT((${mm},${rad},${sr}))REPRESENTATION_CONTEXT('','3D'))`);
    const solids = build({ add, num, list, pt, dir, axis, vertex, plane, edge, face, solid });
    add(`SHAPE_DEFINITION_REPRESENTATION(${dshape},${add(`ADVANCED_BREP_SHAPE_REPRESENTATION('',${list([axis([0, 0, 0], [0, 0, 1], [1, 0, 0]), ...solids])},${ctx})`)})`);
    return `ISO-10303-21;\nHEADER;\nFILE_DESCRIPTION(('Mostly Subsonic model, millimetres'),'2;1');\nFILE_NAME('${name}.step','${new Date().toISOString().slice(0, 19)}',(''),(''),'Mostly Subsonic','Mostly Subsonic','');\nFILE_SCHEMA(('AUTOMOTIVE_DESIGN { 1 0 10303 214 1 1 1 1 }'));\nENDSEC;\nDATA;\n${L.map((s, i) => `#${i + 1}=${s};`).join('\n')}\nENDSEC;\nEND-ISO-10303-21;\n`;
  }
  // Exact circle as nine control points: direction up, direction sideways, weight
  const CIRCLE = [[1, 0, 1], [1, 1, W], [0, 1, 1], [-1, 1, W], [-1, 0, 1], [-1, -1, W], [0, -1, 1], [1, -1, W], [1, 0, 1]];
  const frame = g => ({ o: [g.x, g.y, 0], t: [cos(g.a), sin(g.a), 0], n: [-sin(g.a), cos(g.a), 0] });
  function sweepSurface(S, rings) {
    const d = [0]; rings.forEach((g, i) => { if (i) d.push(d[i - 1] + hypot(g.x - rings[i - 1].x, g.y - rings[i - 1].y, g.r - rings[i - 1].r)); }); const t = d.map(x => x / d.at(-1));
    const cols = CIRCLE.map(([u, z]) => spline(rings.map(g => { const { o, n } = frame(g); return [o[0] + g.r * u * n[0], o[1] + g.r * u * n[1], g.r * z]; }), t)), c = cols[0];
    const grid = S.list(cols.slice(0, 8).concat(cols[0]).map(k => S.list(k.ctrl.map(S.pt)))), wt = S.list(CIRCLE.map(k => S.list(c.ctrl.map(() => S.num(k[2])))));
    const surf = S.add(`(BOUNDED_SURFACE()B_SPLINE_SURFACE(2,${c.degree},${grid},.UNSPECIFIED.,.T.,.F.,.F.)B_SPLINE_SURFACE_WITH_KNOTS((3,2,2,2,3),${S.list(c.mult)},(0.,0.25,0.5,0.75,1.),${S.list(c.knots.map(S.num))},.UNSPECIFIED.)GEOMETRIC_REPRESENTATION_ITEM()RATIONAL_B_SPLINE_SURFACE(${wt})REPRESENTATION_ITEM('')SURFACE())`);
    const seam = S.add(`B_SPLINE_CURVE_WITH_KNOTS('',${c.degree},${S.list(c.ctrl.map(S.pt))},.UNSPECIFIED.,.F.,.F.,${S.list(c.mult)},${S.list(c.knots.map(S.num))},.UNSPECIFIED.)`);
    return { surf, seam };
  }
  const ringEdge = (S, g) => { const { o, t, n } = frame(g), v = S.vertex([o[0] + g.r * n[0], o[1] + g.r * n[1], 0]); return { v, e: S.edge(v, v, S.add(`CIRCLE('',${S.axis(o, t, n)},${S.num(g.r)})`)) }; };
  function stepRound(name, parts) {
    return stepFile(name, S => parts.map(({ title, runs, closed }) => {
      const first = ringEdge(S, runs[0][0]), ends = runs.map((r, i) => closed && i === runs.length - 1 ? first : ringEdge(S, r.at(-1)));
      const faces = runs.map((r, i) => {
        const a = i ? ends[i - 1] : first, b = ends[i];
        if (flat(r)) { const { o, t, n } = frame(r[0]), out = r[0].r > r[1].r, l = [[[a.e, 1]], [[b.e, 0]]]; return S.face(out ? l : l.reverse(), S.plane(o, out ? t : t.map(x => -x), n), true); }
        const { surf, seam } = sweepSurface(S, r), s = S.edge(a.v, b.v, seam); return S.face([[[a.e, 1], [s, 1], [b.e, 0], [s, 0]]], surf, true);
      });
      if (!closed) { const p = frame(runs[0][0]), q = frame(runs.at(-1).at(-1)); faces.push(S.face([[[first.e, 0]]], S.plane(p.o, p.t.map(x => -x), p.n), true), S.face([[[ends.at(-1).e, 1]]], S.plane(q.o, q.t, q.n), true)); }
      return S.solid(title, faces);
    }));
  }
  /* parts: [title, outline, z0, z1] */
  function stepPrisms(name, parts) {
    return stepFile(name, S => parts.map(([title, q, z0, z1]) => {
      if (area2(q) < 0) q = [...q].reverse(); const n = q.length, lo = q.map(p => S.vertex([...p, z0])), hi = q.map(p => S.vertex([...p, z1]));
      const line = (a, b, va, vb) => S.edge(va, vb, S.add(`LINE('',${S.pt(a)},${S.add(`VECTOR('',${S.dir(b.map((x, k) => x - a[k]))},1.)`)})`));
      const el = q.map((p, i) => line([...p, z0], [...q[(i + 1) % n], z0], lo[i], lo[(i + 1) % n])), eh = q.map((p, i) => line([...p, z1], [...q[(i + 1) % n], z1], hi[i], hi[(i + 1) % n])), up = q.map((p, i) => line([...p, z0], [...p, z1], lo[i], hi[i]));
      return S.solid(title, [S.face([eh.map(e => [e, 1])], S.plane([...q[0], z1], [0, 0, 1], [1, 0, 0]), true), S.face([[...el].reverse().map(e => [e, 0])], S.plane([...q[0], z0], [0, 0, -1], [1, 0, 0]), true),
        ...q.map((p, i) => { const m = (i + 1) % n, d = [q[m][0] - p[0], q[m][1] - p[1], 0]; return S.face([[[el[i], 1], [up[m], 1], [eh[i], 0], [up[i], 0]]], S.plane([...p, z0], [d[1], -d[0], 0], d), true); })]);
    }));
  }
  function save(name, data, type = 'application/octet-stream') { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type })); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
  return { lipShape, ductRings, ductWall, ductAir, spikeParts, rampOutlines, roundTriangles, tube, ears, at, prism, volume, stl, stepRound, stepPrisms, save, SEG };
})();
if (typeof module !== 'undefined') module.exports = Solid;
