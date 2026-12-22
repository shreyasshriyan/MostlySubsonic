/* CAD files. Turns a sized inlet into the bodies that were asked for, then writes them as STEP, STL or curves in any unit.
   A round body is a list of ring runs (see solid.js). A flat body is a list of plane faces, each a loop of corners seen
   counterclockwise from outside. Every face has a name, which becomes a patch name in the mesher. */
const Cad = (() => {
  const S = typeof Solid !== 'undefined' ? Solid : require('./solid.js'), { sin, cos, sqrt, PI, hypot, abs } = Math, W = Math.SQRT1_2;
  // k is units per millimetre, digits the decimals that keep a tenth of a micron, dxf the DXF unit code
  const UNITS = { mm: { id: 'mm', k: 1, name: 'millimetres', digits: 4, dxf: 4 }, cm: { id: 'cm', k: .1, name: 'centimetres', digits: 5, dxf: 5 }, m: { id: 'm', k: .001, name: 'metres', digits: 7, dxf: 6 }, in: { id: 'in', k: 1 / 25.4, name: 'inches', digits: 6, dxf: 1 }, ft: { id: 'ft', k: 1 / 304.8, name: 'feet', digits: 7, dxf: 2 } };

  // ---------- which bodies ----------
  const pick = (g, d) => ({ ...g, l: g.l + d, x: g.x + d * cos(g.a), y: g.y + d * sin(g.a) }), back = r => [...r].reverse();
  /* shape: inlet, air, both, around or filled. split keeps parts apart, tail is extra length at the outlet in mm,
     far the distance to the outer boundary in lip diameters. k comes from parts() on the page. */
  function bodies(k, { shape = 'inlet', split = false, half = false, tail = 0, far = 10 } = {}) {
    const inlet = shape === 'inlet' || shape === 'both', air = shape === 'air' || shape === 'both';
    let out;
    if (k.rings) {
      const { inner, outer, lip, edge } = k.rings, end = inner.at(-1), more = tail > 0 ? [[end, pick(end, tail)]] : [], name = more.map(() => 'outlet_pipe');
      const lo = outer.slice(0, edge + 1), od = outer.slice(edge), li = inner.slice(0, lip + 1), id = inner.slice(lip);
      if (shape === 'filled') out = [{ title: 'Filled inlet', runs: [lo, od], names: ['lip_outside', 'duct_outside'], caps: ['front', 'back'] }];
      else if (shape === 'around') { const R = 2 * far * outer[0].r, y = end.y / 2, a = { x: outer[0].x - R, y, a: 0, r: R }, b = { ...a, x: end.x, l: end.l }; out = [{ title: 'Air', runs: [[a, b], [b, outer.at(-1)], back(od), back(lo), li, id, ...more], names: ['farfield', 'farfield', 'duct_outside', 'lip_outside', 'lip_inside', 'duct_inside', ...name], caps: ['farfield', 'outlet'] }]; }
      else out = [...(!inlet ? [] : split ? lipAndDuct(k.rings) : [S.ductWall(k.rings)]),
      ...(air ? [{ title: 'Air', runs: [li, id, ...more], names: ['lip_inside', 'duct_inside', ...name], caps: ['inlet', 'outlet'] }] : [])];
    } else if (k.k) {
      const { spike, cowl, body, roof, skin, cone } = k.k, b = body.at(-1), r = roof.at(-1), b2 = pick(b, tail), r2 = pick(r, tail), sharp = hypot(skin[0].x - roof[0].x, skin[0].r - roof[0].r) < 1e-9, pipe = (g, h) => tail > 0 ? [[g, h]] : [], n = pipe(1, 1).map(() => 'outlet_pipe');
      const edge = sharp ? [] : [[skin[0], roof[0]]];
      if (shape === 'filled') { const x = skin[0].x, on = { x, y: 0, a: 0, r: cone[0].r + (body[0].r - cone[0].r) * (x - cone[0].x) / (body[0].x - cone[0].x) }; out = [{ title: 'Filled inlet', runs: [[cone[0], on], [on, skin[0]], skin], names: ['cone', 'front', 'cowl_outside'], caps: ['tip', 'back'] }]; }
      else if (shape === 'around') { const R = 2 * far * roof[0].r, a = { x: cone[0].x - R, y: 0, a: 0, r: R }, c = { ...a, x: b.x }; out = [{ title: 'Air', runs: [[a, c], [c, skin.at(-1)], back(skin), ...edge, roof, ...pipe(r, r2), [tail > 0 ? r2 : r, tail > 0 ? b2 : b], ...pipe(b2, b), back(body), [body[0], cone[0]]], names: ['farfield', 'farfield', 'cowl_outside', ...edge.map(() => 'lip_edge'), 'cowl_inside', ...n, 'outlet', ...n, 'spike_body', 'cone'], caps: ['farfield', 'tip'] }]; }
      else out = [...(inlet ? [spike, cowl] : []), ...(air ? [{ title: 'Air', closed: true, runs: [roof, ...pipe(r, r2), [tail > 0 ? r2 : r, tail > 0 ? b2 : b], ...pipe(b2, b), back(body), [body[0], roof[0]]], names: ['cowl_inside', ...n, 'outlet', ...n, 'spike_body', 'inlet'] }] : [])];
    } else out = channel(k.o, k.z, k.wall, { shape, split, half, tail, far, inlet, air });
    return out.map(b => ({ ...b, half }));
  }
  /* Lip and duct as two parts that meet on a flat ring at the throat, like a bolted joint. */
  function lipAndDuct({ inner, outer, lip, edge }) {
    const k = outer.findIndex(g => g.x === 0), cut = outer[k], ends = (a, b) => b > a ? [outer.slice(a, b + 1)] : [], head = [...ends(0, Math.min(k, edge)), ...ends(edge, k)], body = [...ends(k, edge), ...ends(Math.max(k, edge), outer.length - 1)];
    return [{ title: 'Lip', closed: true, runs: [...head, [cut, inner[lip]], back(inner.slice(0, lip + 1))], names: ['lip_outside', ...head.slice(1).map(() => 'duct_outside'), 'joint', 'lip_inside'] },
      { title: 'Duct', closed: true, runs: [...body, [outer.at(-1), inner.at(-1)], back(inner.slice(lip)), [inner[lip], cut]], names: [...body.slice(1).map(() => 'lip_outside'), 'duct_outside', 'exit_rim', 'duct_inside', 'joint'] }];
  }
  /* Flat-sided inlet. The side plate outline is exactly ramp + cowl + air, so one body needs no trimming. */
  function channel(o, z, wall, { shape, split, half, tail, far, inlet, air }) {
    const ccw = q => S.area2(q) < 0 ? back(q) : q, A = ccw(o.ramp), B = ccw(o.cowl), C = ccw(o.air), P = ccw(o.side), Z = z + wall, z0 = half ? 0 : -Z, y0 = half ? 0 : -z;
    const key = p => p.map(v => v.toFixed(7)).join(), edges = q => q.map((p, i) => [p, q[(i + 1) % q.length]]), has = (q, [a, b]) => edges(q).some(([c, d]) => key(c) === key(b) && key(d) === key(a));
    const wallFace = ([a, b], u, v, name) => ({ name, pts: [[...a, u], [...b, u], [...b, v], [...a, v]] }), cap = (q, u, up, name) => ({ name, pts: (up ? q : back(q)).map(p => [...p, u]) });
    const box = (title, q, u, v, name, low, high) => ({ title, faces: [cap(q, v, true, high), cap(q, u, false, low), ...edges(q).map(e => wallFace(e, u, v, name(e)))] });
    const sym = half ? 'symmetry' : 'side_outside', n = o.air.length, front = [o.air[n - 1], o.air[0]], rear = [o.air[n - 3], o.air[n - 2]], is = (e, f) => [key(e[0]), key(e[1])].sort().join('|') === [key(f[0]), key(f[1])].sort().join('|');
    const one = () => ({ title: 'Inlet', faces: [cap(P, Z, true, 'side_outside'), ...(half ? [cap(A, 0, false, sym), cap(B, 0, false, sym)] : [cap(P, -Z, false, 'side_outside')]), cap(C, z, false, 'side_inside'), ...(half ? [] : [cap(C, -z, true, 'side_inside')]),
      ...[[A, 'ramp'], [B, 'cowl']].flatMap(([q, t]) => edges(q).map(e => has(C, e) ? wallFace(e, y0, z, t + '_inside') : wallFace(e, z0, Z, t + '_outside'))),
      ...edges(C).filter(e => is(e, front) || is(e, rear)).flatMap(e => [wallFace(e, z, Z, 'side_edge'), ...(half ? [] : [wallFace(e, -Z, -z, 'side_edge')])])] });
    if (shape === 'filled') return [box('Filled inlet', P, z0, Z, () => 'outside', sym, 'side_outside')];
    if (shape === 'around') {
      const L = 2 * far * Math.max(...P.map(p => p[1])) / 2, xs = P.map(p => p[0]), ys = P.map(p => p[1]), q = [[Math.min(...xs) - L, Math.min(...ys) - L], [Math.max(...xs) + L, Math.min(...ys) - L], [Math.max(...xs) + L, Math.max(...ys) + L], [Math.min(...xs) - L, Math.max(...ys) + L]];
      const outer = box('Air', q, half ? 0 : -Z - L, Z + L, () => 'farfield', half ? 'symmetry' : 'farfield', 'farfield'), solid = one().faces;
      if (!half) return [{ ...outer, voids: [solid] }];
      outer.faces[1].holes = solid.filter(f => f.name === 'symmetry').map(f => back(f.pts)); // the ramp and cowl meet the symmetry plane
      return [{ title: 'Air', faces: [...outer.faces, ...solid.filter(f => f.name !== 'symmetry').map(f => ({ ...f, pts: back(f.pts) }))] }];
    }
    const out = []; if (inlet) out.push(...(split ? [box('Ramp', A, y0, z, e => has(C, e) ? 'ramp_inside' : 'ramp_outside', half ? 'symmetry' : 'joint', 'joint'), box('Cowl', B, y0, z, e => has(C, e) ? 'cowl_inside' : 'cowl_outside', half ? 'symmetry' : 'joint', 'joint'), box('Side left', P, z, Z, () => 'side_edge', 'side_inside', 'side_outside'), ...(half ? [] : [box('Side right', P, -Z, -z, () => 'side_edge', 'side_outside', 'side_inside')])] : [one()]));
    if (air) { const f = o.air[n - 4], g = o.air[n - 3], l = hypot(g[0] - f[0], g[1] - f[1]), d = [(g[0] - f[0]) / l * tail, (g[1] - f[1]) / l * tail], q = o.air.map((p, i) => i === n - 3 || i === n - 2 ? [p[0] + d[0], p[1] + d[1]] : p), Q = ccw(q), out2 = [q[n - 3], q[n - 2]];
      out.push(box('Air', Q, y0, z, e => is(e, front) ? 'inlet' : is(e, out2) ? 'outlet' : is(e, [q[n - 2], q[n - 1]]) ? 'cowl_inside' : 'ramp_inside', half ? 'symmetry' : 'side_inside', 'side_inside')); }
    return out;
  }
  const scaleRing = (g, k) => ({ ...g, x: g.x * k, y: g.y * k, r: g.r * k, l: g.l * k }), scalePts = (q, k) => q.map(p => p.map(v => v * k)), scaleFace = (f, k) => ({ ...f, pts: scalePts(f.pts, k), holes: f.holes?.map(h => scalePts(h, k)) });
  const scale = (b, k) => b.runs ? { ...b, runs: b.runs.map(r => r.map(g => scaleRing(g, k))) } : { ...b, faces: b.faces.map(f => scaleFace(f, k)), voids: b.voids?.map(v => v.map(f => scaleFace(f, k))) };

  // ---------- triangles, grouped by face name ----------
  const flip = t => t.map(([a, b, c]) => [a, c, b]);
  function join(faces) { // splits every edge at corners that lie on it, so neighbouring faces share all their corners
    const all = [...new Map(faces.flatMap(f => [f.pts, ...(f.holes || [])].flat()).map(p => [p.map(v => v.toFixed(9)).join(), p])).values()];
    const fix = q => q.flatMap((a, i) => { const b = q[(i + 1) % q.length], d = b.map((v, j) => v - a[j]), L = hypot(...d); return [a, ...all.map(p => { const e = p.map((v, j) => v - a[j]), t = e.reduce((s, v, j) => s + v * d[j], 0) / L; return [t, hypot(...e.map((v, j) => v - d[j] * t / L)), p]; }).filter(([t, off]) => t > L * 1e-7 && t < L * (1 - 1e-7) && off < L * 1e-9).sort((x, y) => x[0] - y[0]).map(x => x[2])]; });
    return faces.map(f => ({ ...f, pts: fix(f.pts), holes: f.holes?.map(fix) }));
  }
  const normal = q => { const n = [0, 0, 0]; q.forEach((a, i) => { const b = q[(i + 1) % q.length]; for (let j = 0; j < 3; j++) n[j] += a[(j + 1) % 3] * b[(j + 2) % 3] - a[(j + 2) % 3] * b[(j + 1) % 3]; }); const l = hypot(...n); return n.map(v => v / l); };
  function plate({ pts, holes = [] }) {
    const n = normal(pts), i = n.map(abs).indexOf(Math.max(...n.map(abs))), [u, v] = n[i] > 0 ? [(i + 1) % 3, (i + 2) % 3] : [(i + 2) % 3, (i + 1) % 3], flat = p => [p[u], p[v]];
    const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]), hit = (a, b, c, d) => cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0;
    let q = pts; // each hole is joined to the outline by the shortest cut that crosses nothing
    holes.forEach((h, m) => { let best = null; const lines = [q, ...holes.slice(m)].flatMap(l => l.map((p, j) => [flat(p), flat(l[(j + 1) % l.length])])); q.forEach((a, x) => h.forEach((b, y) => { const d = hypot(...a.map((w, j) => w - b[j])); if ((!best || d < best[0]) && !lines.some(([c, e]) => hit(flat(a), flat(b), c, e))) best = [d, x, y]; })); const [, x, y] = best; q = [...q.slice(0, x + 1), ...h.slice(y), ...h.slice(0, y + 1), ...q.slice(x)]; });
    return S.ears(q.map(flat)).map(t => t.map(j => q[j]));
  }
  function patches(body) {
    const out = new Map(), put = (n, t) => out.set(n, [...(out.get(n) || []), ...t]);
    if (body.faces) { for (const f of join(body.faces)) put(f.name, plate(f)); for (const v of body.voids || []) for (const f of join(v)) put(f.name, flip(plate(f))); return out; }
    const { runs, names, caps, closed, half } = body, N = half ? S.SEG / 2 : S.SEG, at = (g, k) => { const p = S.at(g, k % S.SEG); if (half && k % N === 0) p[2] = 0; return p; };
    runs.forEach((r, i) => { const t = []; for (let j = 1; j < r.length; j++) for (let k = 0; k < N; k++) { const a = at(r[j - 1], k), b = at(r[j - 1], k + 1), c = at(r[j], k + 1), d = at(r[j], k); t.push([a, b, c], [a, c, d]); } put(names[i], t); });
    const fan = (g, turn) => Array.from({ length: N }, (_, k) => { const c = [g.x, g.y, 0], a = at(g, k), b = at(g, k + 1); return turn ? [c, b, a] : [c, a, b]; }), first = runs[0][0], last = runs.at(-1).at(-1);
    if (!closed) { put(caps[0], fan(first, true)); put(caps[1], fan(last)); }
    if (half) {
      const line = runs.flatMap((r, i) => i ? r.slice(1) : r), top = line.map(g => at(g, 0)), low = line.map(g => at(g, N)), mid = g => [g.x, g.y, 0];
      const loops = closed ? [top.slice(0, -1), low.slice(0, -1)] : [[...top, mid(last), ...back(low), mid(first)]];
      for (const l of loops) { const q = S.area2(l) > 0 ? back(l) : l; put('symmetry', plate({ pts: q })); }
    }
    return out;
  }
  const triangles = body => [...patches(body).values()].flat();
  function stl(list, unit = 'mm') {
    const tris = list.flatMap(triangles), v = new DataView(new ArrayBuffer(84 + 50 * tris.length)); `Mostly Subsonic, units are ${UNITS[unit].name}`.split('').forEach((c, i) => v.setUint8(i, c.charCodeAt())); v.setUint32(80, tris.length, true);
    tris.forEach(([a, b, c], i) => { [...unitNormal(a, b, c), ...a, ...b, ...c].forEach((x, k) => v.setFloat32(84 + 50 * i + 4 * k, x, true)); }); return v.buffer;
  }
  const unitNormal = (a, b, c) => { const u = b.map((x, k) => x - a[k]), w = c.map((x, k) => x - a[k]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = hypot(...n) || 1; return n.map(x => x / l); };
  /* Text STL with one named block for each face name, which OpenFOAM and STAR-CCM+ read as patches. */
  function stlNamed(list) {
    const out = [], f = p => p.map(x => (abs(x) < 1e-12 ? 0 : x).toPrecision(9)).join(' ');
    for (const b of list) for (const [n, t] of patches(b)) { const name = list.length > 1 ? `${b.title.toLowerCase().replace(/ /g, '_')}_${n}` : n; out.push('solid ' + name); for (const [a, c, d] of t) out.push(` facet normal ${f(unitNormal(a, c, d))}`, '  outer loop', '   vertex ' + f(a), '   vertex ' + f(c), '   vertex ' + f(d), '  endloop', ' endfacet'); out.push('endsolid ' + name); }
    return out.join('\n') + '\n';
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
  function stepFile(name, unit, build, wire) {
    const L = [], add = s => { L.push(s); return '#' + L.length; }, num = x => { const s = x.toFixed(10).replace(/0+$/, ''); return s === '-0.' ? '0.' : s; }, list = a => '(' + a.join(',') + ')';
    const pt = p => add(`CARTESIAN_POINT('',${list(p.map(num))})`), dir = d => { const l = hypot(...d); return add(`DIRECTION('',${list(d.map(x => num(x / l)))})`); };
    const axis = (o, z, x) => add(`AXIS2_PLACEMENT_3D('',${pt(o)},${dir(z)},${dir(x)})`), vertex = p => add(`VERTEX_POINT('',${pt(p)})`), plane = (o, z, x) => add(`PLANE('',${axis(o, z, x)})`);
    const edge = (a, b, c) => add(`EDGE_CURVE('',${a},${b},${c},.T.)`), loop = es => add(`EDGE_LOOP('',${list(es.map(([e, f]) => add(`ORIENTED_EDGE('',*,*,${e},${f ? '.T.' : '.F.'})`)))})`);
    const line = (a, b) => add(`LINE('',${pt(a)},${add(`VECTOR('',${dir(b.map((x, k) => x - a[k]))},1.)`)})`), bspline = k => add(`B_SPLINE_CURVE_WITH_KNOTS('',${k.degree},${list(k.ctrl.map(pt))},.UNSPECIFIED.,.F.,.F.,${list(k.mult)},${list(k.knots.map(num))},.UNSPECIFIED.)`);
    const face = (title, loops, surf, same) => add(`ADVANCED_FACE('${title}',${list(loops.map((l, i) => add(`${i ? 'FACE_BOUND' : 'FACE_OUTER_BOUND'}('',${loop(l)},.T.)`)))},${surf},${same ? '.T.' : '.F.'})`);
    const shell = faces => add(`CLOSED_SHELL('',${list(faces)})`), solid = (title, faces, voids = []) => voids.length ? add(`BREP_WITH_VOIDS('${title}',${shell(faces)},${list(voids.map(v => add(`ORIENTED_CLOSED_SHELL('',*,${shell(v)},.F.)`)))})`) : add(`MANIFOLD_SOLID_BREP('${title}',${shell(faces)})`);
    const context = add("APPLICATION_CONTEXT('core data for automotive mechanical design processes')"); add(`APPLICATION_PROTOCOL_DEFINITION('international standard','automotive_design',2000,${context})`);
    const product = add(`PRODUCT('${name}','${name}','',(${add(`PRODUCT_CONTEXT('',${context},'mechanical')`)}))`); add(`PRODUCT_RELATED_PRODUCT_CATEGORY('part','',(${product}))`);
    const def = add(`PRODUCT_DEFINITION('design','',${add(`PRODUCT_DEFINITION_FORMATION('','',${product})`)},${add(`PRODUCT_DEFINITION_CONTEXT('part definition',${context},'design')`)})`), dshape = add(`PRODUCT_DEFINITION_SHAPE('','',${def})`);
    const si = p => add(`(LENGTH_UNIT()NAMED_UNIT(*)SI_UNIT(${p},.METRE.))`), old = (n, mm) => { const base = si('.MILLI.'), d = add('DIMENSIONAL_EXPONENTS(1.,0.,0.,0.,0.,0.,0.)'); return add(`(CONVERSION_BASED_UNIT('${n}',${add(`LENGTH_MEASURE_WITH_UNIT(LENGTH_MEASURE(${mm}),${base})`)})LENGTH_UNIT()NAMED_UNIT(${d}))`); };
    const len = { mm: () => si('.MILLI.'), cm: () => si('.CENTI.'), m: () => si('$'), in: () => old('INCH', '25.4'), ft: () => old('FOOT', '304.8') }[unit](), rad = add('(NAMED_UNIT(*)PLANE_ANGLE_UNIT()SI_UNIT($,.RADIAN.))'), sr = add('(NAMED_UNIT(*)SI_UNIT($,.STERADIAN.)SOLID_ANGLE_UNIT())');
    const unc = add(`UNCERTAINTY_MEASURE_WITH_UNIT(LENGTH_MEASURE(${num(1e-4 * UNITS[unit].k)}),${len},'distance_accuracy_value','')`), ctx = add(`(GEOMETRIC_REPRESENTATION_CONTEXT(3)GLOBAL_UNCERTAINTY_ASSIGNED_CONTEXT((${unc}))GLOBAL_UNIT_ASSIGNED_CONTEXT((${len},${rad},${sr}))REPRESENTATION_CONTEXT('','3D'))`);
    const items = build({ add, num, list, pt, dir, axis, vertex, plane, edge, line, bspline, face, solid }), o = axis([0, 0, 0], [0, 0, 1], [1, 0, 0]);
    add(`SHAPE_DEFINITION_REPRESENTATION(${dshape},${wire ? add(`GEOMETRICALLY_BOUNDED_WIREFRAME_SHAPE_REPRESENTATION('',${list([o, add(`GEOMETRIC_CURVE_SET('',${list(items)})`)])},${ctx})`) : add(`ADVANCED_BREP_SHAPE_REPRESENTATION('',${list([o, ...items])},${ctx})`)})`);
    return `ISO-10303-21;\nHEADER;\nFILE_DESCRIPTION(('Mostly Subsonic model, ${UNITS[unit].name}'),'2;1');\nFILE_NAME('${name}.step','${new Date().toISOString().slice(0, 19)}',(''),(''),'Mostly Subsonic','Mostly Subsonic','');\nFILE_SCHEMA(('AUTOMOTIVE_DESIGN { 1 0 10303 214 1 1 1 1 }'));\nENDSEC;\nDATA;\n${L.map((s, i) => `#${i + 1}=${s};`).join('\n')}\nENDSEC;\nEND-ISO-10303-21;\n`;
  }
  // Exact circle as nine control points: direction up, direction sideways, weight. The first five make half of it
  const CIRCLE = [[1, 0, 1], [1, 1, W], [0, 1, 1], [-1, 1, W], [-1, 0, 1], [-1, -1, W], [0, -1, 1], [1, -1, W], [1, 0, 1]];
  const frame = g => ({ o: [g.x, g.y, 0], t: [cos(g.a), sin(g.a), 0], n: [-sin(g.a), cos(g.a), 0] }), rim = (g, s) => [g.x - s * g.r * sin(g.a), g.y + s * g.r * cos(g.a), 0];
  function roundFaces(F, { runs, names, caps, closed, half }) {
    const ring = g => { const { o, t, n } = frame(g), a = F.vertex(rim(g, 1)), b = half ? F.vertex(rim(g, -1)) : a; return { a, b, g, e: F.edge(a, b, F.add(`CIRCLE('',${F.axis(o, t, n)},${F.num(g.r)})`)) }; };
    const first = ring(runs[0][0]), ends = runs.map((r, i) => closed && i === runs.length - 1 ? first : ring(r.at(-1))), up = [], down = [];
    const faces = runs.map((r, i) => {
      const a = i ? ends[i - 1] : first, b = ends[i], [p, q] = [r[0], r.at(-1)], two = r.length === 2 && abs(p.a - q.a) < 1e-9, along = (q.x - p.x) * cos(p.a) + (q.y - p.y) * sin(p.a), across = -(q.x - p.x) * sin(p.a) + (q.y - p.y) * cos(p.a), size = abs(p.r) + abs(q.r);
      const { o, t, n } = frame(p), level = two && abs(along) < size * 1e-9, coax = two && !level && abs(across) < size * 1e-9; let surf, same = true, rails;
      if (level) { const out = p.r > q.r; surf = F.plane(o, out ? t : t.map(x => -x), n); }
      else if (coax) { const grow = q.r - p.r, s = p.r < q.r === along > 0 ? 1 : -1, at = grow < 0 ? q : p; same = along > 0; surf = abs(grow) < size * 1e-9 ? F.add(`CYLINDRICAL_SURFACE('',${F.axis(o, t, n)},${F.num(p.r)})`) : F.add(`CONICAL_SURFACE('',${F.axis(frame(at).o, t.map(x => x * s), n)},${F.num(at.r)},${F.num(Math.atan(abs(grow / along)))})`); }
      else {
        const d = [0]; r.forEach((g, j) => { if (j) d.push(d[j - 1] + hypot(g.x - r[j - 1].x, g.y - r[j - 1].y, g.r - r[j - 1].r)); }); const T = d.map(x => x / d.at(-1)), arc = half ? CIRCLE.slice(0, 5) : CIRCLE;
        const cols = arc.map(([u, z]) => spline(r.map(g => { const f = frame(g); return [f.o[0] + g.r * u * f.n[0], f.o[1] + g.r * u * f.n[1], g.r * z]; }), T)), c = cols[0], rows = cols.map(k => () => F.list(k.ctrl.map(F.pt))), lists = half ? rows.map(f => f()) : (l => [...l, l[0]])(rows.slice(0, 8).map(f => f()));
        surf = F.add(`(BOUNDED_SURFACE()B_SPLINE_SURFACE(2,${c.degree},${F.list(lists)},.UNSPECIFIED.,${half ? '.F.' : '.T.'},.F.,.F.)B_SPLINE_SURFACE_WITH_KNOTS(${half ? '(3,2,3)' : '(3,2,2,2,3)'},${F.list(c.mult)},${half ? '(0.,0.5,1.)' : '(0.,0.25,0.5,0.75,1.)'},${F.list(c.knots.map(F.num))},.UNSPECIFIED.)GEOMETRIC_REPRESENTATION_ITEM()RATIONAL_B_SPLINE_SURFACE(${F.list(arc.map(k => F.list(c.ctrl.map(() => F.num(k[2])))))})REPRESENTATION_ITEM('')SURFACE())`);
        rails = [F.bspline(c), half && F.bspline(cols[4])];
      }
      rails ||= [level && !half ? null : F.line(rim(p, 1), rim(q, 1)), half && F.line(rim(p, -1), rim(q, -1))];
      if (level && !half) { const l = [[[a.e, 1]], [[b.e, 0]]]; return F.face(names[i], p.r > q.r ? l : l.reverse(), surf, true); }
      const s0 = F.edge(a.a, b.a, rails[0]), s1 = half ? F.edge(a.b, b.b, rails[1]) : s0; up.push(s0); down.push(s1);
      return F.face(names[i], [[[a.e, 1], [s1, 1], [b.e, 0], [s0, 0]]], surf, same);
    });
    const last = ends.at(-1), mid = c => half ? F.edge(c.a, c.b, F.line(rim(c.g, 1), rim(c.g, -1))) : null; let m0, m1;
    if (!closed) { const p = frame(first.g), q = frame(last.g); m0 = mid(first); m1 = mid(last); faces.push(F.face(caps[0], [[[first.e, 0], ...(half ? [[m0, 1]] : [])]], F.plane(p.o, p.t.map(x => -x), p.n), true), F.face(caps[1], [[[last.e, 1], ...(half ? [[m1, 0]] : [])]], F.plane(q.o, q.t, q.n), true)); }
    if (half) { const pl = () => F.plane([0, 0, 0], [0, 0, -1], [1, 0, 0]), u = up.map(e => [e, 1]), v = back(down).map(e => [e, 0]); faces.push(...(closed ? [F.face('symmetry', [u], pl(), true), F.face('symmetry', [v], pl(), true)] : [F.face('symmetry', [[...u, [m1, 1], ...v, [m0, 0]]], pl(), true)])); }
    return faces;
  }
  function flatFaces(F, list) {
    const V = new Map(), E = new Map(), key = p => p.map(v => (abs(v) < 1e-9 ? 0 : v).toFixed(9)).join(), vertex = p => { const k = key(p); if (!V.has(k)) V.set(k, F.vertex(p)); return V.get(k); };
    const edge = (a, b) => { const x = key(a), y = key(b); if (E.has(x + '|' + y)) return [E.get(x + '|' + y), 1]; if (E.has(y + '|' + x)) return [E.get(y + '|' + x), 0]; const e = F.edge(vertex(a), vertex(b), F.line(a, b)); E.set(x + '|' + y, e); return [e, 1]; };
    return join(list).map(f => { const n = normal(f.pts), d = f.pts[1].map((v, i) => v - f.pts[0][i]); return F.face(f.name, [f.pts, ...(f.holes || [])].map(q => q.map((p, i) => edge(p, q[(i + 1) % q.length]))), F.plane(f.pts[0], n, d), true); });
  }
  /* list is already in the unit of the file */
  const step = (name, list, unit = 'mm') => stepFile(name, unit, F => list.map(b => F.solid(b.title, b.runs ? roundFaces(F, b) : flatFaces(F, b.faces), (b.voids || []).map(v => flatFaces(F, v)))));

  /* The half section above the axis as a closed outline to revolve. A bent duct is straightened along its centreline,
     which keeps every radius, area and volume. */
  function profile({ runs, closed }) {
    const q = runs.flat().map(g => [Number.isFinite(g.l) ? g.l : g.x, g.r]), out = closed ? q : [[q[0][0], 0], ...q, [q.at(-1)[0], 0]];
    return out.filter((p, i) => hypot(p[0] - out.at(i - 1)[0], p[1] - out.at(i - 1)[1]) > 1e-9);
  }

  /* The same half section as smooth curves, one for each face, which revolve into clean surfaces. */
  function stepProfile(name, list, unit) {
    return stepFile(name, unit, F => list.flatMap(({ runs, closed }) => {
      const at = g => [Number.isFinite(g.l) ? g.l : g.x, g.r, 0], first = at(runs[0][0]), last = at(runs.at(-1).at(-1)), all = runs.map(r => r.map(at)).concat(closed ? [] : [[last, [last[0], 0, 0]], [[last[0], 0, 0], [first[0], 0, 0]], [[first[0], 0, 0], first]]);
      return all.map(q => { const d = [0]; q.forEach((p, i) => { if (i) d.push(d[i - 1] + hypot(p[0] - q[i - 1][0], p[1] - q[i - 1][1])); }); return F.bspline(spline(q, d.map(v => v / d.at(-1)))); });
    }), true);
  }

  // ---------- the duct as curves ----------
  /* Points along the duct from the throat to the engine face: distance, centre, angle, radius and the walls above and below.
     fine is the shape from duct.js with many points, n how many to keep. */
  function stations(shape, D, n, k = 1) {
    return Array.from({ length: n }, (_, i) => { const p = shape[Math.round(i * (shape.length - 1) / (n - 1))], g = { x: p.x * D * k, y: p.y * D * k, a: p.a, r: p.r * D * k }; return { s: p.s * D * k, ...g, top: rim(g, 1), low: rim(g, -1) }; });
  }
  const CURVES = { centre: p => [p.x, p.y, 0], top: p => p.top, bottom: p => p.low };
  function stationsCSV(list, unit) {
    const d = UNITS[unit].digits, f = v => (abs(v) < .5 * 10 ** -d ? 0 : v).toFixed(d), rows = [['point', ...['distance', 'x', 'y'].map(t => `${t}_${unit}`), 'angle_deg', `radius_${unit}`, `area_${unit}2`, ...['top_x', 'top_y', 'bottom_x', 'bottom_y'].map(t => `${t}_${unit}`)]];
    list.forEach((p, i) => rows.push([i + 1, f(p.s), f(p.x), f(p.y), (p.a * 180 / PI).toFixed(6), f(p.r), (PI * p.r * p.r).toPrecision(10), f(p.top[0]), f(p.top[1]), f(p.low[0]), f(p.low[1])])); return rows.map(r => r.join(',')).join('\r\n') + '\r\n';
  }
  /* Centreline, both walls and the round sections, as smooth curves to loft or sweep. */
  function stepCurves(name, fine, list, unit) {
    return stepFile(name, unit, F => { const t = fine.map(p => p.s / fine.at(-1).s); return [...Object.values(CURVES).map(c => F.bspline(spline(fine.map(c), t))), ...list.map(g => { const { o, t: u, n } = frame(g); return F.add(`CIRCLE('',${F.axis(o, u, n)},${F.num(g.r)})`); })]; }, true);
  }
  return { UNITS, profile, stepProfile, bodies, scale, triangles, patches, stl, stlNamed, step, stations, stationsCSV, stepCurves, CURVES, spline };
})();
if (typeof module !== 'undefined') module.exports = Cad;
