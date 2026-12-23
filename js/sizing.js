/* Mostly Subsonic sizing page: requirements in, a sized inlet, a 3D view and CAD files out.
   Physics is in physics.js, duct.js and cone.js, sizing in sizer.js and solid shapes in solid.js. */
{
  const $ = id => document.getElementById(id), P = Physics, KEY = 'mostlysubsonic-size', pc = (x, d = 1) => (x * 100).toFixed(d) + '%', mm = x => x >= 1000 ? Math.round(x).toLocaleString('en') : +x.toFixed(x < 10 ? 2 : x < 100 ? 1 : 0) + '', rad = d => d * Math.PI / 180;
  const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt()};`);
  const TYPES = { s: 'S-duct', straight: 'Straight', cone: 'Spike', ramp: 'Ramp' }, sub = t => t === 's' || t === 'straight';
  const LIMIT = { s: [0, 1.6], straight: [0, 1.6], cone: [1.4, 5], ramp: [1.5, 8] };
  // key: label, unit, min, max, step, which types use it
  const FIELD = { M: ['Flight Mach', '', 0, 8, .05], h: ['Altitude', 'km', 0, 40, .5], mdot: ['Engine airflow', 'kg/s', .01, 1000, 1], need: ['Recovery target', '%', 1, 100, .5],
    face: ['Engine face diameter', 'mm', 20, 4000, 10, 's straight'], L: ['Duct length', 'mm', 20, 20000, 50, 's straight'], off: ['Offset', 'mm', 0, 8000, 10, 's'], aspect: ['Width over height', '', .3, 5, .1, 'ramp'],
    Mth: ['Throat Mach', '', .3, .85, .01, 's straight'], rough: ['Wall roughness', 'µm', 0, 100, 1, 's straight'], wall: ['Wall thickness', 'mm', .5, 100, .5],
    cr: ['Lip area over throat area', '', 1.02, 1.6, .01, 's straight'], dh: ['Lip width over cowl width', '', .7, .99, .01, 's straight'], li: ['Inside, length over depth', '', 1, 4, .1, 's straight'], lo: ['Outside, length over depth', '', 1, 8, .1, 's straight'], edge: ['Edge thickness', 'mm', 0, 10, .1, 'cone ramp'], wedge: ['Cowl wedge angle', '°', 3, 20, .5, 'cone ramp'] };
  const base = { type: 's', M: .8, h: 11, mdot: 16, need: 97, face: 600, L: 2200, off: 500, aspect: 1.2, Mth: .6, cr: 1.3, dh: .9, li: 2, lo: 3, edge: .5, wedge: 6, rough: 0, wall: 6, kind: 'arcs', n: 3, mode: 'ramjet', custom: null };
  const T = { NASA: { p: 101325, T: 288.15 } };
  const EX = [
    ['S-duct, Mach 0.8', { ...base }],
    ['S-duct, NASA TM 105809', { ...base, M: 0, h: 0, mdot: +(Duct.flow(.6) * Math.PI * .2042 ** 2 / 4 * T.NASA.p / Math.sqrt(Duct.R * T.NASA.T)).toFixed(3), face: 251.4, L: 1021, off: 273.6, wall: 4 }],
    ['S-duct, RAE M2129', { ...base, M: .2, h: 0, mdot: 2.62, face: 152.4, L: 457.2, off: 137.2, Mth: .59, cr: 1.25, wall: 3, kind: 'cosine' }],
    ['Straight, Mach 1.4', { ...base, type: 'straight', M: 1.4, h: 12, mdot: 40, need: 93, face: 850, L: 2000, off: 0 }],
    ['Spike, Mach 2.2', { ...base, type: 'cone', M: 2.2, h: 16, mdot: 30, need: 85 }],
    ['Ramp, Mach 3', { ...base, type: 'ramp', M: 3, h: 20, mdot: 30, need: 81 }]];
  let badLink = false, S = { ...base }, hist = [], R = null, err = '', view = 'whole';
  const okState = o => o && TYPES[o.type] && Object.keys(FIELD).every(k => Number.isFinite(o[k])) && ['arcs', 'cosine'].includes(o.kind) && o.n >= 1 && o.n <= 5 && ['ramjet', 'scramjet'].includes(o.mode) && (o.custom === null || Array.isArray(o.custom) && o.custom.length === o.n && o.custom.every(x => x > 0 && x < 40));
  const read = s => { const o = JSON.parse(s), q = Object.fromEntries(Object.keys(base).map(k => [k, o[k] ?? base[k]])); if (!okState(q)) throw 0; for (const k in FIELD) q[k] = Math.min(FIELD[k][3], Math.max(FIELD[k][2], q[k])); q.M = Math.min(LIMIT[q.type][1], Math.max(LIMIT[q.type][0], q.M)); return q; };
  try { S = read(localStorage[KEY]); } catch { /* first visit */ }
  try { if (location.hash.startsWith('#d=')) S = read(decodeURIComponent(location.hash.slice(3))); } catch { badLink = true; /* a broken link opens the last design */ }

  const { duct, ramps, solve } = Sizing;

  // ---------- solids and the 3D model ----------
  function parts(q, r) {
    if (sub(q.type)) {
      const most = Math.max(r.lip / 2 / q.dh, r.lip / 2 + q.wall, q.face / 2 + q.wall), tight = Duct.bendRadius(q.L / r.D, r.off / r.D, q.kind) * r.D;
      if (tight < most) throw new Error('This duct would pass through itself, because its bend is tighter than the duct is wide. Make the duct longer or the offset smaller');
      const rings = Solid.ductRings(Duct.shape(q.L / r.D, r.off / r.D, r.ar, q.kind, 1600), r.D, q.wall, q); return { rings, solid: [Solid.ductWall(rings)], air: [Solid.ductAir(rings)] };
    }
    if (q.type === 'cone') { const k = Solid.spikeParts(r.c, r.Rc, q.wall, q); return { k, solid: [k.spike, k.cowl], air: [k.air] }; }
    const o = Solid.rampOutlines(r.g.geometry, q.mode, r.H, q.wall, q), z = r.W / 2; return { o, z, wall: q.wall, solid: [['Ramp', o.ramp, -z, z], ['Cowl', o.cowl, -z, z], ['Side left', o.side, z, z + q.wall], ['Side right', o.side, -z - q.wall, -z]], air: [['Air', o.air, -z, z]] };
  }
  const triangles = list => list.flatMap(p => Array.isArray(p) ? Solid.prism(...p.slice(1)) : Solid.roundTriangles(p));
  const F32 = list => new Float32Array(list.flat()), tri = (t, v, n) => t.flatMap(([a, b, c]) => { const u = b.map((x, i) => x - a[i]), w = c.map((x, i) => x - a[i]), k = n || [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; return [a, b, c].map(p => [...p, ...k, v]); });
  /* Smooth tube. val gives the colour of ring i. */
  function skin(rings, val) {
    const N = Solid.SEG, pts = rings.map(g => Array.from({ length: N }, (_, k) => Solid.at(g, k))), out = [];
    const nor = (i, k) => { const a = pts[Math.min(i + 1, pts.length - 1)][k], b = pts[Math.max(i - 1, 0)][k], c = pts[i][(k + 1) % N], d = pts[i][(k + N - 1) % N], u = a.map((x, j) => x - b[j]), w = c.map((x, j) => x - d[j]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n) || 1; return n.map(x => x / l); };
    const far = [0]; rings.forEach((g, i) => { if (i) far.push(far[i - 1] + Math.hypot(g.x - rings[i - 1].x, g.y - rings[i - 1].y)); }); const wide = Math.max(...rings.map(g => g.r));
    const V = pts.map((r, i) => [...r, r[0]].map((p, k) => [...p, ...nor(i, k % N), val(i), far[i], 2 * Math.PI * wide * k / N]));
    for (let i = 1; i < V.length; i++) for (let k = 0; k < N; k++) { const n = k + 1; out.push(V[i - 1][k], V[i - 1][n], V[i][n], V[i - 1][k], V[i][n], V[i][k]); } return out;
  }
  const side = (g, s) => Solid.at(g, s ? 0 : Solid.SEG / 2), strip = (a, b, s) => { const t = []; for (let i = 1; i < a.length; i++) { const [p, q, r, u] = [side(a[i - 1], s), side(a[i], s), side(b[i], s), side(b[i - 1], s)]; t.push([p, q, r], [p, r, u]); } return tri(t, -2, [0, 0, 1]); };
  const poly = q => tri(Solid.ears(q).map(t => t.map(i => [...q[i], 0])), -2, [0, 0, 1]), ccw = q => q.reduce((s, p, i) => { const n = q[(i + 1) % q.length]; return s + p[0] * n[1] - n[0] * p[1]; }, 0) < 0 ? [...q].reverse() : q;
  /* Fills between two outlines at the cut, whatever their point counts */
  const section = (a, b, s) => poly(ccw([...a.map(g => side(g, s).slice(0, 2)), ...[...b].reverse().map(g => side(g, s).slice(0, 2))].filter((p, i, q) => { const o = q.at(i - 1); return Math.hypot(p[0] - o[0], p[1] - o[1]) > 1e-6; })));
  /* What sits around a duct in an aircraft: stiffeners, the flange that bolts it to the engine, the engine's fan and its case.
     Only for the picture. None of it goes into the sizes, the volumes or the CAD files. */
  function fittings(outer, inner, D, wall, edge) {
    const len = [0]; outer.forEach((g, i) => { if (i) len.push(len[i - 1] + Math.hypot(g.x - outer[i - 1].x, g.y - outer[i - 1].y)); });
    const total = len.at(-1), on = l => { let i = 1; while (i < len.length - 1 && len[i] < l) i++; const a = outer[i - 1], b = outer[i], u = Math.min(1, Math.max(0, (l - len[i - 1]) / (len[i] - len[i - 1] || 1))), m = k => a[k] + (b[k] - a[k]) * u; return { x: m('x'), y: m('y'), a: m('a'), r: m('r') }; };
    const metal = [], cuts = [], hoop = (l, wide, high) => { const a = on(l - wide / 2), b = on(l + wide / 2), up = g => ({ ...g, r: g.r + high }), in_ = g => ({ ...g, r: g.r - wall * .5 }), run = [[in_(a), up(a)], [up(a), up(b)], [up(b), in_(b)]]; metal.push(...run.flatMap(q => skin(q, () => -.6))); for (const s of [1, 0]) cuts.push(...poly(ccw([in_(a), up(a), up(b), in_(b)].map(g => side(g, s).slice(0, 2))))); };
    // one frame behind the lip, then straight stiffeners along the skin up to the flange
    const first = Math.min(total * .45, len[edge] + D * .12), last = total - D * .05, half = D * .011, tall = D * .02, m = 40; if (last - first > D * .3) { hoop(first, D * .05, D * .03);
      for (let i = 0; i < 12; i++) { const f = Math.PI * (i + .5) / 6, row = Array.from({ length: m + 1 }, (_, j) => { const g = on(first + (last - first) * j / m), q = (r, t) => { const y = r * Math.cos(f) - t * Math.sin(f), z = r * Math.sin(f) + t * Math.cos(f); return [g.x - y * Math.sin(g.a), g.y + y * Math.cos(g.a), z]; }; return [q(g.r - wall * .3, half), q(g.r + tall, half), q(g.r + tall, -half), q(g.r - wall * .3, -half)]; }); for (let j = 1; j <= m; j++) for (let k = 0; k < 3; k++) metal.push(...tri([[row[j - 1][k], row[j][k], row[j][k + 1]], [row[j - 1][k], row[j][k + 1], row[j - 1][k + 1]]], -.6)); } }
    const thick = D * .05; hoop(total - thick / 2, thick, D * .075);
    // bolts around the flange, on the side you can see from the front
    const e = on(total - thick), turn = (g, f, r, back) => { const y = r * Math.cos(f), x = -back; return [g.x + x * Math.cos(g.a) - y * Math.sin(g.a), g.y + x * Math.sin(g.a) + y * Math.cos(g.a), r * Math.sin(f)]; };
    for (let i = 0; i < 20; i++) { const f = 2 * Math.PI * (i + .5) / 20, R = e.r + D * .042, w = D * .014, c = (j, b) => { const h = Math.PI / 3 * j, dr = w * Math.cos(h), dt = w * Math.sin(h); return turn(e, f + dt / R, R + dr, b); }, h = D * .022;
      for (let j = 0; j < 6; j++) metal.push(...tri([[c(j, 0), c(j + 1, 0), c(j + 1, h)], [c(j, 0), c(j + 1, h), c(j, h)], [turn(e, f, R, h), c(j, h), c(j + 1, h)]], -.4)); }
    // the fan: twisted blades around a cone, just behind the end of the duct
    const g = inner.at(-1), fan = [], hub = g.r * .3, at = (f, r, back) => turn(g, f, r, back), deep = D * .16;
    for (let i = 0; i < 22; i++) { const f = 2 * Math.PI * i / 22, m = 5, row = Array.from({ length: m + 1 }, (_, j) => { const u = j / m, r = hub + (g.r * .985 - hub) * u, lean = .55 + .55 * u, w = deep * .8 * Math.cos(lean), t = deep * 1.5 * Math.sin(lean) / r * (.55 + .45 * u); return [at(f + .22 * u, r, -deep * .1), at(f + .22 * u + t, r, -deep * .1 - w)]; }); for (let j = 1; j <= m; j++) fan.push(...tri([[row[j - 1][0], row[j][0], row[j][1]], [row[j - 1][0], row[j][1], row[j - 1][1]]], i % 2 ? -.6 : -.4)); }
    const nose = Array.from({ length: 9 }, (_, i) => { const u = i / 8, p = at(0, 0, D * .1 * (1 - u * u) - deep * .1); return { x: p[0], y: p[1], a: g.a, r: Math.max(.01, hub * 1.04 * u) }; }); fan.push(...skin(nose, () => -.8));
    const back = at(0, 0, -deep); fan.push(...tri(Array.from({ length: Solid.SEG }, (_, j) => { const p = j2 => at(2 * Math.PI * j2 / Solid.SEG, g.r, -deep); return [back, p(j), p(j + 1)]; }), -.2));
    // the front of the engine: a fan case that narrows to the core
    const G = outer.at(-1).r, ring = (b, r) => { const p = at(0, 0, -b); return { x: p[0], y: p[1], a: g.a, r }; }, wide = G + D * .055, box = [ring(0, wide), ring(D * .34, wide), ring(D * .46, wide * .9), ring(D * .62, wide * .74), ring(D * .72, wide * .7)], hollow = [ring(0, G), ring(D * .7, G * .68)];
    const flatSkin = (q, v) => { for (let i = 1; i < q.length; i++) metal.push(...skin([q[i - 1], q[i]], () => v)); }; flatSkin(box, -.2); flatSkin([ring(D * .16, wide), ring(D * .16, wide + D * .03), ring(D * .2, wide + D * .03), ring(D * .2, wide)], -.6); flatSkin([box.at(-1), { ...box.at(-1), r: .01 }], -.2);
    for (const s of [1, 0]) cuts.push(...section(box, [ring(0, G), ring(D * .34, G), ring(D * .46, G * .9), ring(D * .62, G * .74), ring(D * .72, G * .7)], s));
    return { metal, cuts, fan, deep: D * .72 };
  }
  /* Position along and around the surface in tows, for the carbon and the brushed metal. Flat parts use their own plane. */
  const weave = (list, tow) => list.map(p => { const [x, y, z, a, b, c] = p, big = Math.max(Math.abs(a), Math.abs(b), Math.abs(c)), t = p.length > 7 ? [p[7], p[8]] : big === Math.abs(c) ? [x, y] : big === Math.abs(b) ? [x, z] : [y, z]; return [...p.slice(0, 7), t[0] / tow, t[1] / tow]; });
  const rnd = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const lane = (p, speed) => { const t = [0]; for (let i = 1; i < p.length; i++) t.push(t[i - 1] + Math.hypot(...p[i].map((x, k) => x - p[i - 1][k])) / ((speed[i] + speed[i - 1]) / 2)); return { p, t }; };

  function model(q, r, k) {
    const out = [], lanes = [], next = rnd(7), all = ['cut', 'whole'], tow = (sub(q.type) ? r.D : q.type === 'cone' ? r.Rc * 2 : r.H) / 21, put = (data, show, glass) => out.push({ data: F32(weave(data, tow)), show, glass }); let lo, hi, range;
    if (sub(q.type)) {
      const { inner, outer } = k.rings, line = r.d.lines.estimate, lipN = inner.length - inner.filter(g => g.s !== undefined).length, ml = Duct.subsonicMach(Duct.flow(q.Mth) / q.cr);
      const near = s => line.reduce((a, b) => Math.abs(b.s - s) < Math.abs(a.s - s) ? b : a).M, Ms = inner.map((g, i) => i < lipN ? Duct.subsonicMach(Math.min(Duct.flow(1), Duct.flow(q.Mth) * (r.D / 2 / g.r) ** 2)) : near(g.s));
      range = [Math.min(...Ms), Math.max(...Ms)]; const c = i => (Ms[i] - range[0]) / (range[1] - range[0] || 1), end = [outer.at(-1), inner.at(-1)];
      const extra = fittings(outer, inner, r.D, q.wall, k.rings.edge), lipEnd = k.rings.edge;
      put([...skin(inner, c), ...skin(outer.slice(0, lipEnd + 1), () => -.8), ...skin(outer.slice(lipEnd), () => -1.2), ...skin(end, () => -.6), ...extra.metal, ...extra.fan], all); put([...section(outer, inner, 1), ...section(outer, inner, 0), ...extra.cuts], ['cut']);
      put([...skin(inner, c), ...tri(Array.from({ length: Solid.SEG }, (_, j) => [[inner.at(-1).x, inner.at(-1).y, 0], Solid.at(inner.at(-1), j), Solid.at(inner.at(-1), (j + 1) % Solid.SEG)]), c(inner.length - 1))], ['air']);
      const rc = r.lip / 2, far = rc * Math.sqrt(Math.min(r.stream, 5)), M0 = q.M > 1 ? P.normalShock(q.M).M : Math.max(q.M, .12), front = Array.from({ length: 9 }, (_, i) => { const u = i / 9; return { x: inner[0].x - r.lip * 1.3 * (1 - u), y: 0, a: 0, r: far + (rc - far) * u * u * (3 - 2 * u), M: M0 + (ml - M0) * u * u }; });
      const path = [...front, ...inner.map((g, i) => ({ ...g, M: Ms[i] }))], pace = q.L / 2.6 / q.Mth;
      for (let i = 0; i < 90; i++) { const f = Math.PI * (1 + next()), e = Math.sqrt(next()) * .93; lanes.push(lane(path.map(g => { const y = g.r * e * Math.sin(f) * -1 * (i % 2 ? 1 : -1), z = -g.r * e * Math.abs(Math.cos(f)); return [g.x - y * Math.sin(g.a), g.y + y * Math.cos(g.a), z]; }), path.map(g => g.M * pace))); }
      const top = Math.max(...outer.map(g => g.r)); lo = [front[0].x, Math.min(-top, r.off - top), -top]; hi = [q.L + top * .2 + extra.deep, Math.max(top, r.off + top), top];
    } else if (q.type === 'cone') {
      const { body, roof, skin: hull, cone } = k.k, Mi = r.c.surfaceMach, M2 = r.c.M2; range = [M2, q.M]; const c = M => (M - range[0]) / (range[1] - range[0]);
      put([...skin([...cone, body[0]], () => c(Mi)), ...skin(body, () => c(M2)), ...skin(hull, () => -1), ...skin([...roof].reverse(), () => c(M2)), ...skin([hull.at(-1), roof.at(-1)], () => -1), ...skin([body.at(-1), { ...body.at(-1), r: .01 }], () => -1)], all);
      const mid = [...cone, ...body]; put([...section(hull, roof, 1), ...section(hull, roof, 0), ...poly(ccw([...mid.map(g => [g.x, g.r]), ...[...mid].reverse().map(g => [g.x, -g.r])]))], ['cut']);
      put([...skin(roof, () => c(M2)), ...skin([...body].reverse(), () => c(M2)), ...skin([roof.at(-1), body.at(-1)], () => c(M2)), ...skin([body[0], roof[0]], () => c(M2))], ['air']);
      const tip = { x: .01, y: 0, a: 0, r: .01 * r.Rc }; put(skin([tip, { ...roof[0] }], () => -3), ['cut', 'air'], true);
      const rays = r.c.rays, beta = r.c.beta, cn = rad(r.c.cone), along = Math.hypot(body[0].x, body[0].r), pace = r.Rc / q.M * 1.1, xEnd = roof.at(-1).x;
      for (let i = 0; i < 110; i++) { // follow the conical field, then the passage
        const f = Math.PI * next() * (i % 2 ? 1 : -1), r0 = r.Rc * Math.sqrt(.02 + .96 * next()), pts = [[-r.Rc * .6, r0]], v = [q.M]; let x = r0 / Math.tan(rad(beta)), y = r0; pts.push([x, y]); v.push(q.M);
        for (let n = 0; n < 400; n++) { const a = Math.atan2(y, x) * 180 / Math.PI, g = rays.find(w => w[0] <= a) || rays.at(-1), h = r.Rc * .02; if (x * Math.cos(cn) + y * Math.sin(cn) >= along) break; x += h * Math.cos(rad(g[2])); y += h * Math.sin(rad(g[2])); if (n % 5 === 0) { pts.push([x, y]); v.push(g[1]); } }
        pts.push([x, y]); v.push(Mi); const u = Math.min(.97, Math.max(.03, Math.hypot(x - body[0].x, y - body[0].r) / Math.hypot(roof[0].x - body[0].x, roof[0].r - body[0].r)));
        body.forEach((b, j) => { if (j) { pts.push([b.x + (roof[j].x - b.x) * u, b.r + (roof[j].r - b.r) * u]); v.push(M2); } });
        lanes.push(lane(pts.map(([a, b]) => [a, b * Math.cos(f), -b * Math.abs(Math.sin(f))]), v.map(m => m * pace)));
      }
      const w = hull.at(-1).r; lo = [-r.Rc * .6, -w, -w]; hi = [xEnd, w, w];
    } else {
      const { ramp, cowl, air: gas, side: plate } = k.o, z = r.W / 2, st = r.g.stations, geo = r.g.geometry, m = p => p.map(x => x * r.H), C = geo.corners.map(m), F = m(geo.shoulder), Lp = m(geo.lip), n = C.length, eF = gas[n + 1], eR = gas[n + 2];
      range = [st.at(-1).M, q.M]; const c = M => (M - range[0]) / (range[1] - range[0]), quad = (a, b, v, z0 = -z, z1 = z) => tri([[[...a, z0], [...b, z0], [...b, z1]], [[...a, z0], [...b, z1], [...a, z1]]], v), up = r.H * .0015, lift = p => [p[0], p[1] + up], drop = p => [p[0], p[1] - up];
      put([...tri(triangles(k.solid.slice(0, 2)), -1), ...tri(triangles([k.solid[3]]), -1), ...C.flatMap((p, i) => quad(lift(p), lift(C[i + 1] || F), c(st[i + 1].M))), ...quad(lift(F), lift(eF), c(range[0])), ...quad(drop(Lp), drop(eR), c(range[0]))], all);
      put(tri(triangles([k.solid[2]]), -1), ['whole']); put([...poly(ccw(ramp)), ...poly(ccw(cowl))], ['cut']);
      put([...C.flatMap((p, i) => tri(Solid.prism([p, C[i + 1] || F, Lp], -z, z), c(st[i + 1].M))), ...tri(Solid.prism([F, eF, eR, Lp], -z, z), c(range[0]))], ['air']);
      put([...C.flatMap(p => quad(p, Lp, -3)), ...quad(F, Lp, -3)], ['cut'], true);
      const cut = (p, a, A, B) => { const dx = B[0] - A[0], dy = B[1] - A[1], ca = Math.cos(a), sa = Math.sin(a), t = ((A[0] - p[0]) * dy - (A[1] - p[1]) * dx) / (ca * dy - sa * dx); return [p[0] + t * ca, p[1] + t * sa]; }, pace = r.H / q.M * 1.2, exit = q.mode === 'ramjet' ? rad(st[n].angle) : 0;
      for (let i = 0; i < 110; i++) { let p = [-r.H * .6, r.H * (.03 + .94 * next())], a = 0; const pts = [p], v = [q.M], w = -z * next() * .96; for (let j = 0; j < n; j++) { p = cut(p, a, C[j], Lp); a = rad(st[j + 1].angle); pts.push(p); v.push(st[j].M); } p = cut(p, a, F, Lp); pts.push(p); v.push(st[n].M); p = cut(p, exit, eF, eR); pts.push(p); v.push(range[0]); lanes.push(lane(pts.map(b => [...b, w]), v.map(x => x * pace))); }
      const yy = plate.map(p => p[1]); lo = [-r.H * .6, 0, -z - q.wall]; hi = [eR[0], Math.max(...yy), z + q.wall];
    }
    return { parts: out, lanes, box: [lo, hi], range, tow };
  }

  // ---------- words ----------
  function facts(q, r) {
    const ok = (t, n) => ['ok', t, n], see = (t, n) => ['see', t, n], bad = (t, n) => ['bad', t, n], c = [], big = [], size = [];
    // The outside of the cowl is a wedge in the free stream. Past the limit its shock detaches and drag jumps
    const outer = (q, lean) => { const a = lean + q.wedge, most = P.theta(q.M, P.betaMax(q.M)); return a <= most ? ok('Cowl lip', `Its outside meets the air at ${a.toFixed(0)}°, under the ${most.toFixed(0)}° where the shock there would detach.`) : see('Cowl lip', `Its outside meets the air at ${a.toFixed(0)}°. Past ${most.toFixed(0)}° the shock there detaches. That adds drag and can spill air, and the recovery and airflow shown assume it stays attached. Turning the flow this far outside the lip always has this cost. ${q.type === 'ramp' ? 'Smaller ramp angles, or part of the turning inside the inlet, lower it.' : 'Real spikes do part of the turning inside the inlet to lower it.'}`); };
    // Recovery is an answer, not an input, so it is judged against measured ducts or the usual military reference
    const mil = P.mil(q.M), worst = Math.min(...Duct.TESTS.map(t => t.recovery)), both = Duct.TESTS.map(t => pc(t.recovery)).join(' and ');
    c.push(sub(q.type) ? r.off ? r.recovery >= worst - .005 ? ok('Recovery', `${pc(r.recovery)}, give or take half a point. The NASA and RAE test ducts measured ${both}.`) : see('Recovery', `${pc(r.recovery)}, below the ${both} measured in the NASA and RAE test ducts. A longer duct or a smaller offset helps.`) : ok('Recovery', `${pc(r.recovery)}, from ${q.M > 1 ? 'the shock and ' : ''}wall friction only.`)
      : ['info', 'Recovery', `${pc(r.recovery)} after the shocks. The MIL-E-5008B reference of ${pc(mil)} is for a whole inlet, and the turn, the diffuser and friction still have to come off this figure.${r.recovery < mil && q.type === 'ramp' && q.n < 5 && q.mode === 'ramjet' ? ' More ramps help.' : ''}`]);
    if (sub(q.type)) {
      const margin = 1 - q.mdot / r.d.choke, s = r.stream;
      big.push(['Pressure recovery, estimated', pc(r.recovery), r.off ? `${pc(r.best)} at best, if the flow never swirls or separates` : 'Wall friction only, if the flow stays attached'], ['Throat diameter', mm(r.D) + ' mm', `Lip ${mm(r.lip)} mm across`], ['Mach at the engine', r.M2.toFixed(2), `Slowed from ${q.Mth.toFixed(2)} at the throat`], ['Room before choking', pc(margin, 0), `Chokes at ${+r.d.choke.toPrecision(3)} kg/s in the ideal case`],
        ['Mass-flow ratio', s === Infinity ? '–' : s.toFixed(2), s === Infinity ? 'Standing still, so air comes from all around' : s > 1.02 ? 'The inlet pulls air in from around the lip' : s < .98 ? `${pc(1 - s, 0)} of the air ahead goes around the lip` : 'The stream fits the lip']);
      c.push(q.Mth <= .7 ? ok('Throat', `Mach ${q.Mth.toFixed(2)} leaves ${pc(margin, 0)} before it chokes.`) : see('Throat', `Mach ${q.Mth.toFixed(2)} is fast. In NASA's CFD of a tighter version of the M2129 duct, supersonic flow appeared well above Mach 0.70.`));
      c.push(r.M2 >= .35 && r.M2 <= .62 ? ok('Engine face', `Mach ${r.M2.toFixed(2)}. Often 0.4 to 0.6, so check it against your engine.`) : see('Engine face', `Mach ${r.M2.toFixed(2)}. Often 0.4 to 0.6, so check it against your engine.`));
      const turn = r.d.turn, tight = Duct.bendRadius(q.L / r.D, r.off / r.D, q.kind), cone = 2 * Math.atan((q.face - r.D) / 2 / q.L) * 180 / Math.PI;
      if (r.off) c.push(turn <= 30.6 && tight >= 2.35 ? ok('Bend', `It turns ${turn.toFixed(0)}° with a tightest radius of ${tight.toFixed(1)} throat widths, inside the range of the two test ducts.`) : see('Bend', `It turns ${turn.toFixed(0)}° with a tightest radius of ${tight.toFixed(1)} throat widths. The test ducts stop at 30° and 2.4, so the real loss may be higher.`));
      c.push(r.ar <= 1.55 && cone <= 10 ? ok('Widening', `The area grows ${r.ar.toFixed(2)} times, like a ${cone.toFixed(1)}° cone. That is gentle enough to stay attached.`) : cone > 10 ? see('Widening', `It widens like a ${cone.toFixed(0)}° cone. Past about 10° the flow usually separates, and this estimate does not count that loss.`) : see('Widening', `The area grows ${r.ar.toFixed(2)} times. The test ducts stop at 1.52, so the flow may separate sooner.`));
      const still = 1 - Duct.sharpLip(0, q.Mth), now = 1 - Duct.sharpLip(Math.min(q.M, 1), q.Mth);
      c.push(q.cr >= 1.25 ? ok('Lip', `Area ratio ${q.cr.toFixed(2)}. Boeing and NASA used about 1.30 to 1.35 to keep the air attached at take-off.`) : see('Lip', `An area ratio of ${q.cr.toFixed(2)} is thin for take-off, where a fully sharp lip would lose ${pc(still, 0)}. Boeing and NASA used about 1.30 to 1.35.${now > .005 ? ` At this speed it could lose up to ${pc(now, 0)}, which the estimate above does not count.` : ''}`));
      if (q.M > 1) c.push(see('Shock', `The normal shock ahead of the lip costs ${pc(1 - r.ns)} of the total pressure.${q.M > 1.4 ? ' Try a spike or ramps.' : ''}`));
      size.push(['Lip diameter', r.lip], ['Throat diameter', r.D], ['Engine face diameter', q.face], ['Lip to throat', r.D * (Math.sqrt(q.cr) - 1)], ['Throat to engine face', q.L], ['Offset', r.off], ['Wall', q.wall]);
    } else if (q.type === 'cone') {
      const g = r.c; big.push(['Recovery after the shocks', pc(g.recovery), 'Before the turn, the diffuser and friction'], ['Lip diameter', mm(2 * r.Rc) + ' mm', 'Takes in all the air ahead of it'], ['Cone half angle', g.cone.toFixed(1) + '°', 'Gives the highest recovery at this Mach'], ['Shock angle', g.beta.toFixed(1) + '°', 'Meets the lip'], ['Mach after the last shock', g.M2.toFixed(2), `Mach ${g.M1.toFixed(2)} ahead of it`]);
      c.push(ok('Cone shock', `Attached, and it meets the lip at Mach ${q.M.toFixed(2)}.`), outer(q, r.c.cone), see('Support', 'The spike needs struts to hold it. Add them in CAD.'), see('Diffuser', `The passage ends just after the throat at Mach ${g.M2.toFixed(2)}. Add a widening duct up to the engine face. It will cost some recovery.`)); if (r.recovery < mil) c.push(see('Option', 'Real spikes often use two cone angles or a curved spike for higher recovery. This page sizes one cone.'));
      const e = r.k; size.push(['Lip diameter', 2 * r.Rc], ['Lip distance from the tip', g.lip[0] * r.Rc], ['Gap at the lip', g.gap * r.Rc], ['Widest part of the spike', e ? 2 * Math.max(...e.body.map(b => b.r)) : 0], ['Total length', e ? e.roof.at(-1).x : 0], ['Wall', q.wall]);
    } else {
      const g = r.g, st = g.stations, hot = g.T * r.a.T, a = g.ramps.map(x => x.toFixed(1) + '°').join(', '), lean = st[g.ramps.length].angle;
      big.push(['Recovery after the shocks', pc(g.recovery), 'Before the turn, the diffuser and friction'], ['Capture size', `${mm(r.W)} × ${mm(r.H)}`, 'Width by height, mm'], [g.ramps.length > 1 ? 'Ramp angles' : 'Ramp angle', a, q.custom ? 'Your own angles, from first to last' : q.mode === 'ramjet' ? 'Each turns the flow by this much. Best for this Mach' : 'Each turns the flow by this much, with equal shocks'], ['Mach after the last shock', g.M2.toFixed(2), `Pressure up ${g.p.toFixed(1)} times`], ['Air temperature there', Math.round(hot) + ' K', `${Math.round(r.a.T)} K outside`]);
      c.push(ok('Ramp shocks', `Each is attached and meets the lip at Mach ${q.M.toFixed(2)}.`)); if (hot > 800) c.push(see('Heat', 'Above about 800 K real air departs from this model.'));
      c.push(outer(q, q.mode === 'ramjet' ? lean : 0));
      if (q.mode === 'scramjet') c.push(g.internal <= g.kantrowitz ? ok('Starting', `Internal contraction ${g.internal.toFixed(2)} is under the Kantrowitz limit of ${g.kantrowitz.toFixed(2)}.`) : see('Starting', `Internal contraction ${g.internal.toFixed(2)} is over the Kantrowitz limit of ${g.kantrowitz.toFixed(2)}, so it needs help to start.`));
      else { c.push(see('Diffuser', `The passage ends just after the throat, still pointing ${lean.toFixed(0)}° off the flight direction. Add a duct that turns it back and widens to the engine face. Both cost recovery.`)); }
      const o = r.k; size.push(['Capture width', r.W], ['Capture height', r.H], ['Lip distance from the tip', g.geometry.lip[0] * r.H], ['Throat height', g.geometry.throat * r.H], ['Total length', o ? o.air[g.geometry.corners.length + 2][0] : 0], ['Wall', q.wall]);
    }
    return { c, big, size };
  }

  // ---------- page ----------
  const envelope = Envelope($('envelope')), sweep = Sweep($('sweep')), sky = Sky($('sky')), viewer = (() => { try { return Viewer($('cv')); } catch { return null; } })(); if (!viewer) $('no3d').hidden = false;
  const ICON = { s: '<path d="M3 19c14 0 14-12 40-12"/><path d="M3 27c18 0 20-9 40-9"/><path class="a" d="M3 23h9"/>', straight: '<path d="M3 9c14 0 20-4 40-4"/><path d="M3 21c14 0 20 4 40 4"/><path class="a" d="M3 15h16"/>', cone: '<path d="M18 4c8-2 14-2 25-2"/><path d="M18 26c8 2 14 2 25 2"/><path class="a" d="M43 9H28L4 15l24 6h15"/>', ramp: '<path d="M27 6l16-4"/><path class="a" d="M3 26l12-4 10-6 8-3h10"/><path d="M3 26h40"/>' };
  $('types').innerHTML = Object.entries(TYPES).map(([k, t]) => `<button data-t="${k}" id="t-${k}"><svg viewBox="0 0 46 30" aria-hidden="true">${ICON[k]}</svg><b>${t}</b><small>Mach ${LIMIT[k].join(' to ')}</small></button>`).join('');
  const box = k => { const [t, u, a, b, s, on] = FIELD[k], slide = k === 'M' || k === 'h'; return `<div class="f${slide ? ' slide' : ''}" data-on="${on || ''}" id="w-${k}"><label for="${k}">${t}</label><span class="in"><input type="number" id="${k}" min="${a}" max="${b}" step="${s}"><i>${u}</i></span>${slide ? `<input type="range" id="${k}-r" aria-label="${t}" min="${a}" max="${b}" step="${s}">` : ''}</div>`; };
  $('needs').innerHTML = ['M', 'h', 'mdot'].map(box).join(''); $('space').innerHTML = ['face', 'L', 'off', 'aspect'].map(box).join(''); $('choices').innerHTML = ['Mth', 'rough'].map(box).join(''); $('lipbox').innerHTML = ['cr', 'li', 'dh', 'lo', 'edge', 'wedge', 'wall'].map(box).join('');
  $('goal').innerHTML = box('need');
  const MARK = { info: '<svg viewBox="0 0 26 26" role="img" aria-label="For information"><circle cx="13" cy="13" r="12" fill="none" stroke="var(--rule)" stroke-width="2"/><path d="M13 12v7M13 7.500v.100" stroke="var(--ink)" stroke-width="3" stroke-linecap="round"/></svg>', ok: '<svg viewBox="0 0 26 26" role="img" aria-label="Good"><circle cx="13" cy="13" r="12" fill="none" stroke="var(--rule)" stroke-width="2"/><path d="M8 13.5l3.4 3.4L18.500 9.500" fill="none" stroke="var(--ink)" stroke-width="2.600" stroke-linecap="round" stroke-linejoin="round"/></svg>', see: '<svg viewBox="0 0 26 26" role="img" aria-label="Look at this"><circle cx="13" cy="13" r="12" fill="none" stroke="var(--hot)" stroke-width="2"/><path d="M13 7v7.500M13 18.500v.100" stroke="var(--say)" stroke-width="3" stroke-linecap="round"/></svg>', bad: '<svg viewBox="0 0 26 26" role="img" aria-label="Not met"><circle cx="13" cy="13" r="13" fill="var(--hot)"/><path d="M9 9l8 8M17 9l-8 8" stroke="#fff" stroke-width="2.600" stroke-linecap="round"/></svg>' };
  $('ex').innerHTML = '<option value="">Open an example…</option>' + EX.map((e, i) => `<option value="${i}">${e[0]}</option>`).join('');
  let saved = JSON.stringify(S), P3 = null, wait = 0; const commit = () => { const s = JSON.stringify(S); if (s !== saved) { hist.push(saved); if (hist.length > 60) hist.shift(); saved = s; if (location.hash) history.replaceState(null, '', location.pathname + location.search); } }, flown = {};
  let shown = '', hush = 0;
  function render() {
    err = ''; let shapeErr = ''; try { R = solve(S); } catch (e) { R = null; err = e instanceof Duct.Choked ? 'The duct chokes before the engine gets its air. Lower the throat Mach number or shorten the duct' : e.message; }
    P3 = null; if (R) try { P3 = parts(S, R); R.k = P3.k || P3.o; } catch (e) { shapeErr = e.message; }
    for (const b of $('types').children) b.setAttribute('aria-pressed', b.dataset.t === S.type);
    const light = sky(S.h, S.M); viewer?.sky(light); for (const k in FIELD) { const e = $(k), r = $(k + '-r'); if (document.activeElement !== e) e.value = +S[k].toFixed(4); if (r) { if (k === 'M') [r.min, r.max] = LIMIT[S.type]; r.value = S[k]; r.style.setProperty('--p', (S[k] - r.min) / (r.max - r.min) * 100 + '%'); } const on = $('w-' + k).dataset.on; $('w-' + k).hidden = on && !on.split(' ').includes(S.type); }
    [$('M').min, $('M').max] = LIMIT[S.type]; $('w-M').querySelector('label').textContent = `Flight Mach, ${LIMIT[S.type].join(' to ')}`;
    $('space-h').textContent = sub(S.type) ? 'Space in the aircraft' : 'Shape'; $('space-w').hidden = S.type === 'cone'; $('choices-w').hidden = !sub(S.type); $('kinds').hidden = S.type !== 's'; $('ramp-w').hidden = S.type !== 'ramp';
    for (const b of $('kinds').querySelectorAll('button')) b.setAttribute('aria-pressed', b.dataset.k === S.kind); for (const b of $('modes').children) b.setAttribute('aria-pressed', b.dataset.m === S.mode); $('nr').textContent = S.n + (S.n > 1 ? ' ramps' : ' ramp'); $('less').disabled = S.n < 2; $('more').disabled = S.n > 4; $('own').hidden = !S.custom;
    $('warn').textContent = [err || shapeErr].filter(Boolean).map(s => s + '.').join(''); { const t = $('warn').textContent, b = $('warn').getBoundingClientRect(); if (t && (b.bottom < 0 || b.top > innerHeight || b.height && document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)?.closest('#ask'))) { clearTimeout(hush); $('note').textContent = shown = t; } else if (!t && shown && $('note').textContent === shown) { $('note').textContent = ''; shown = ''; } } $('undo').disabled = !hist.length;
    const w = R && facts(S, R); $('out').innerHTML = w ? w.big.map((b, i) => `<div><dt>${b[0]}</dt><dd class="n${b[1].length > 11 ? ' long' : ''}">${b[1]}</dd><dd>${b[2]}</dd></div>`).join('') : '<div><dt>Pressure recovery</dt><dd class="n">–</dd><dd>No working inlet yet</dd></div>'; $('checks').innerHTML = w ? w.c.map(([s, t, n]) => `<li class="${s}">${MARK[s]}<span><strong>${t}.</strong> ${esc(n)}</span></li>`).join('') : `<li class="bad">${MARK.bad}<span>No working inlet yet. The message over the model says what to change.</span></li>`;
    if (P3) { const m = model(S, R, P3); viewer?.set(m); $('lg').hidden = false; $('lg0').textContent = 'Mach ' + m.range[0].toFixed(2); $('lg1').textContent = m.range[1].toFixed(2); const v = Solid.volume(triangles(P3.solid)) / 1e6, a = Solid.volume(triangles(P3.air)) / 1e6, lit = x => +x.toPrecision(3) + ' L'; $('sizes').innerHTML = [...w.size.map(([t, x]) => [t, mm(x) + ' mm']), ['Solid volume', lit(v)], ['Air volume', lit(a)]].map(([t, x]) => `<tr><td>${t}</td><td>${x}</td></tr>`).join(''); }
    else { viewer?.set({ parts: [], lanes: [], box: [[0, 0, 0], [1, 1, 1]] }); $('lg').hidden = true; $('sizes').innerHTML = '<tr><td>No shape to measure yet.</td></tr>'; }
    for (const b of document.querySelectorAll('.get button, #lipband .row button')) b.disabled = !P3; $('cad').disabled = !P3; lip(); $('sum').disabled = !P3; $('spline').hidden = !sub(S.type); $('spline').disabled = !P3; $('spline').textContent = S.type === 's' ? 'Download the S-duct spline' : 'Download the duct spline'; $('deep').hidden = S.type !== 'ramp'; $('deep').disabled = !R;
    envelope(S, R, LIMIT[S.type]); sweep(S, R); clearTimeout(wait); wait = setTimeout(charts, 60); try { localStorage[KEY] = JSON.stringify(S); } catch { /* storage is optional */ }
  }

  // ---------- the lip ----------
  function lip() {
    const el = $('lipd'); if (!P3) { el.innerHTML = ''; $('lipt').innerHTML = $('lipsay').textContent = $('lipc').textContent = ''; return; }
    const p = Profile.lip(S, R, P3), W = el.clientWidth || 500, H = el.clientHeight || 420, duct = sub(S.type), row = [];
    $('lipsay').textContent = duct ? 'The lip bends air into the inlet. At take-off the engine pulls air in from all around, and a thin lip lets it separate. In fast flight a thick one adds drag.' : 'Every shock meets here. A supersonic lip is nearly sharp, to keep its own shock small.';
    let pts, top, view;
    if (duct) { const x1 = Math.max(p.a * .45, p.e - p.a) + p.R * .08; view = [-p.a - p.R * .16, p.rt - p.R * .1, x1, p.R + p.R * .08]; pts = [...[...p.inside].reverse(), ...p.outside]; const rings = P3.rings; top = { in: [[x1 * 1.6, p.rt]], out: [[x1 * 1.6, p.R]] }; }
    else { const L = p.inside[0], w = S.wall * 5; view = [L[0] - w * .55, L[1] - w * .5, L[0] + w, L[1] + w * .62]; pts = [...[...p.inside].reverse(), ...p.outside]; }
    const k = Math.min(W / (view[2] - view[0]), H / (view[3] - view[1])), cx = (view[0] + view[2]) / 2, cy = (view[1] + view[3]) / 2, X = x => W / 2 + (x - cx) * k, Y = y => H / 2 - (y - cy) * k, at = q => `${X(q[0]).toFixed(1)} ${Y(q[1]).toFixed(1)}`;
    // Solid, then the two curves on top of it
    const shape = duct ? [top.in[0], ...pts, top.out[0]] : pts, id = 'lipclip';
    let g = `<defs><clipPath id="${id}"><rect width="${W}" height="${H}" rx="18"/></clipPath></defs><g clip-path="url(#${id})"><rect width="${W}" height="${H}" fill="var(--bg)" opacity=".55"/>`;
    if (!duct) { const L = p.inside[0], far = S.wall * 9, ang = S.type === 'cone' ? [R.c.beta] : R.g.stations.slice(1, R.g.ramps.length + 1).map((q, i) => R.g.stations[i].angle + q.beta); g += ang.map(a => `<path d="M${at([L[0] - far * Math.cos(rad(a)), L[1] - far * Math.sin(rad(a))])}L${at(L)}" stroke="var(--ink)" stroke-width="1.500" stroke-dasharray="7 6" fill="none"/>`).join(''); }
    g += `<path d="M${shape.map(at).join('L')}Z" fill="#0c1c33" stroke="light-dark(#0c1c33,#5d7799)"/><path d="M${(duct ? [...[...p.inside].reverse()] : [...p.inside].reverse()).map(at).join('L')}" fill="none" stroke="#ff5a1f" stroke-width="5" stroke-linecap="round"/><path d="M${p.outside.map(at).join('L')}" fill="none" stroke="light-dark(#fff,#fff)" stroke-width="5" stroke-linecap="round"/></g>`;
    const text = (x, y, t, a = 'start', c = '') => `<text x="${x}" y="${y}" text-anchor="${a}" style="font-weight:600;${c}">${t}</text>`, dim = (a, b, t, side) => { const [x1, y1, x2, y2] = [X(a[0]), Y(a[1]), X(b[0]), Y(b[1])], v = Math.abs(x1 - x2) < 1; return `<path d="M${x1} ${y1}L${x2} ${y2}M${v ? `${x1 - 5} ${y1}h10M${x2 - 5} ${y2}h10` : `${x1} ${y1 - 5}v10M${x2} ${y2 - 5}v10`}" stroke="var(--ink)" stroke-width="1.500" fill="none"/>` + (v ? text(x1 + side * 10, (y1 + y2) / 2 + 5, t, side > 0 ? 'start' : 'end') : text((x1 + x2) / 2, y1 + side * 20 + (side > 0 ? 6 : 0), t, 'middle')); };
    if (duct) {
      const lx = -p.a - p.R * .035, gy = p.rt - p.R * .035;
      g += dim([-p.a, gy], [0, gy], mm(p.a), 1) + dim([lx, p.rt], [lx, p.rc], mm(p.b), -1) + dim([lx, p.rc], [lx, p.R], mm(p.d), -1) + text(X(-p.a + p.e * .5), Y(p.R) - 12, `Outside ${mm(p.e)} long`, 'middle');
      row.push(['Widest cowl', mm(2 * p.R) + ' mm'], ['Nose radius, inside', mm(p.nose.in) + ' mm'], ['Nose radius, outside', mm(p.nose.out) + ' mm'], ['Loss if this lip were sharp', `${pc(1 - Duct.sharpLip(Math.min(S.M, 1), S.Mth))} now, ${pc(1 - Duct.sharpLip(0, S.Mth))} standing still`]);
      $('lipc').textContent = `Top edge of the inlet, to scale, in mm. Orange is the inside, white the outside. Inside ellipse: ${mm(p.a)} by ${mm(p.b)}. Outside: ${mm(p.e)} by ${mm(p.d)}.`;
    } else {
      const lean = S.type === 'cone' ? R.c.cone : S.mode === 'ramjet' ? R.g.stations[R.g.ramps.length].angle : 0, L = p.inside[0]; g += text(X(L[0]) - 14, Y(L[1]) - 14, 'Shocks meet here', 'end');
      row.push(['Inside angle', lean.toFixed(1) + '°'], ['Outside angle', (lean + S.wedge).toFixed(1) + '°'], ['Shock detaches past', P.theta(S.M, P.betaMax(S.M)).toFixed(1) + '°'], ['Full thickness after', mm(Math.max(0, S.wall - Math.min(S.edge, S.wall * .9)) / Math.tan(rad(S.wedge))) + ' mm']);
      $('lipc').textContent = 'The cowl lip, to scale. Orange is the inside, white the outside. Dashed lines are shocks.';
    }
    el.innerHTML = g; $('lipt').innerHTML = row.map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('');
  }

  // ---------- charts ----------
  function plot(id, lines, { x, y, fx, fy, xt, yt, dots = [], rule, title, from = -Infinity }) {
    const el = $(id), W = el.clientWidth || 400, H = 340, l = 52, b = 48, t = 14, r = 14, X = v => l + (v - x[0]) / (x[1] - x[0]) * (W - l - r), Y = v => H - b - (v - y[0]) / (y[1] - y[0]) * (H - b - t), used = dots.map(d => [X(d[0]) - 9, Y(d[1]) - 9, X(d[0]) + 9, Y(d[1]) + 9]);
    let s = yt.map(v => `<line x1="${l}" x2="${W - r}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--rule)"/><text x="${l - 8}" y="${Y(v) + 5}" text-anchor="end">${fy(v)}</text>`).join('') + xt.map(v => `<text x="${X(v)}" y="${H - b + 20}" text-anchor="middle">${fx(v)}</text>`).join('') + `<text x="${(l + W - r) / 2}" y="${H - 6}" text-anchor="middle" style="fill:var(--soft)">${title}</text>`;
    if (rule != null && rule > y[0] && rule < y[1]) { s += `<line x1="${l}" x2="${W - r}" y1="${Y(rule)}" y2="${Y(rule)}" stroke="var(--ink)" stroke-width="1.5" stroke-dasharray="7 5"/>`; const busy = d => lines.flatMap(L => L.p).filter(p => X(p[0]) > W - r - 96 && Y(p[1]) > Y(rule) + d - 18 && Y(p[1]) < Y(rule) + d + 4).length, d = busy(-4) > busy(20) ? 18 : -7, q = [W - r - 92, Y(rule) + d - 15, W - r, Y(rule) + d + 3]; used.push(q); s += `<text x="${W - r}" y="${Y(rule) + d}" text-anchor="end" style="font-weight:600">Your target</text>`; }
    const px = lines.map(L => L.p.filter(p => p[1] >= y[0] - 1e-9 && p[1] <= y[1] + 1e-9).map(p => [X(p[0]), Y(p[1])])); lines.forEach((L, i) => { if (px[i].length) s += `<path d="M${px[i].map(p => p.map(v => v.toFixed(1)).join(' ')).join('L')}" fill="none" stroke="var(${L.c})" stroke-width="${L.w || 2.5}" ${L.dash ? `stroke-dasharray="${L.dash}"` : ''} stroke-linejoin="round"/>`; });
    lines.forEach((L, i) => { // name each line where there is room
      if (!L.name) return; const w = L.name.length * 7.7; let top = null;
      for (const p of px[i]) if (p[0] >= (from === -Infinity ? 0 : X(from))) for (const [dx, dy] of [[8, -8], [8, 20], [-8 - w, -8], [-8 - w, 20]]) { const q = [p[0] + dx, p[1] + dy - 14, p[0] + dx + w, p[1] + dy + 3]; if (q[0] < l || q[2] > W || q[1] < 0 || q[3] > H - b || used.some(c => q[0] < c[2] && q[2] > c[0] && q[1] < c[3] && q[3] > c[1])) continue;
        const gap = Math.min(60, ...px.filter((_, k) => k !== i).flat().map(k => Math.hypot(Math.max(q[0] - k[0], 0, k[0] - q[2]), Math.max(q[1] - k[1], 0, k[1] - q[3])))); const own = Math.hypot(Math.max(q[0] - p[0], 0, p[0] - q[2]), Math.max(q[1] - p[1], 0, p[1] - q[3])); if (gap > 2 && own < 14 && !px[i].some(k => k[0] > q[0] && k[0] < q[2] && k[1] > q[1] && k[1] < q[3]) && (!top || gap > top.gap)) top = { q, gap }; }
      if (top) { used.push(top.q); s += `<text x="${top.q[0]}" y="${top.q[3] - 4}" style="fill:var(${L.c});font-weight:600">${L.name}</text>`; }
    });
    el.innerHTML = s + dots.map(d => `<circle cx="${X(d[0])}" cy="${Y(d[1])}" r="7" fill="var(--hot)" stroke="var(--fill)" stroke-width="2"/>`).join('');
  }
  let table = null;
  function byMach() { // best recovery of each type, worked out once
    const span = (a, b, n, f) => Array.from({ length: n + 1 }, (_, i) => { const M = a + (b - a) * i / n; return [M, f(M)]; });
    return table ||= { straight: [[0, 1], ...span(1, 4, 40, M => P.normalShock(Math.max(M, 1)).pt)], cone: span(1.4, 4, 26, M => Cone.best(M).recovery), r2: span(1.5, 4, 25, M => P.analyse(M, P.optimumRamps(M, 2)).recovery), r3: span(1.5, 4, 25, M => P.analyse(M, P.optimumRamps(M, 3)).recovery), mil: span(1, 4, 40, P.mil) };
  }
  function charts() {
    const t = byMach(), hot = k => S.type === k || k === 'straight' && S.type === 's' ? { c: '--hot', w: 3.5 } : { c: '--ink' }, r3 = S.type === 'ramp' && S.mode === 'ramjet', at = R && (sub(S.type) ? R.ns : S.mode === 'scramjet' && S.type === 'ramp' ? null : R.recovery), x1 = Math.max(4, S.M > 4 && S.M <= 5 ? S.M : 4);
    plot('pt', [{ p: t.straight, name: 'Straight or S-duct', ...hot('straight') }, { p: t.cone, name: 'Spike', ...hot('cone') }, { p: t.r2, name: '2 ramps', ...(r3 && S.n === 2 ? { c: '--hot', w: 3.5 } : { c: '--ink' }) }, { p: t.r3, name: '3 ramps', ...(r3 && S.n === 3 ? { c: '--hot', w: 3.5 } : { c: '--ink' }) }, { p: t.mil, name: 'MIL-E-5008B', c: '--soft', dash: '3 5', w: 2 }],
      { x: [0, x1], y: [0, 1.02], xt: [0, 1, 2, 3, 4], yt: [0, .25, .5, .75, 1], fx: v => v, fy: v => pc(v, 0), title: 'Flight Mach number', from: 2, dots: at != null && S.M <= x1 ? [[S.M, at]] : [] });
    const step = (a, b) => [.005, .01, .02, .05, .1, .2].find(s => (b - a) / s <= 6) || .25, tick = (a, b, s) => { const q = []; for (let v = Math.ceil(a / s - 1e-9) * s; v <= b + 1e-9; v += s) q.push(+v.toFixed(6)); return q; }; $('meetbox').hidden = true; $('tn').textContent = '';
    if (!R) { $('pd').innerHTML = ''; return; }
    if (sub(S.type)) {
      const top = Math.max(S.L * 1.25, R.D * 8), low = Math.max(R.D, R.off / .55), p = [], best = []; for (let i = 0; i <= 26; i++) { const L = low + (top - low) * i / 26; try { const q = duct({ ...S, L }, 40); p.push([L, q.recovery]); best.push([L, q.best]); } catch { /* not possible at this length */ } }
      const all = [...p, ...best].map(q => q[1]).concat(R.recovery), y0 = Math.max(0, Math.min(...all) - .01), y1 = Math.min(1, Math.max(...all) + .006), s = step(y0, y1), wide = [500, 1000, 2000, 5000].find(w => top / w <= 6) || (top < 500 ? 100 : 10000);
      $('th').textContent = 'How long should the duct be?'; plot('pd', [{ p, name: S.type === 's' ? 'Estimate' : 'Recovery', c: '--hot', w: 3.5 }, ...(S.type === 's' ? [{ p: best, name: 'Best case', c: '--ink' }] : [])], { x: [low, top], y: [y0, y1], xt: tick(low, top, wide), yt: tick(y0, y1, s), fx: v => v.toLocaleString('en'), fy: v => pc(v, s < .01 ? 1 : 0), title: 'Length from throat to engine face, mm', dots: [[S.L, R.recovery]], rule: S.type === 's' ? S.need / 100 : null });
      if (S.type === 's') { $('meetbox').hidden = false; $('meet').textContent = 'Find the shortest duct'; $('tn').textContent = 'A longer duct bends more gently, but its walls add friction.'; } else $('tn').textContent = 'A straight duct only gains friction as it gets longer. Very short ones separate, which this page does not count.';
    } else if (S.type === 'cone') {
      const p = []; for (let b = Math.asin(1 / S.M) * 180 / Math.PI + 1; b < P.betaMax(S.M); b += .5) try { const c = Cone.analyse(S.M, b); p.push([c.cone, c.recovery]); } catch { /* subsonic */ } const y0 = Math.max(0, Math.min(...p.map(q => q[1])) - .03), y1 = Math.min(1, R.recovery + .06), x = [Math.min(...p.map(q => q[0])), Math.max(...p.map(q => q[0]), R.c.cone) + 1];
      $('th').textContent = 'Why this cone angle?'; plot('pd', [{ p, c: '--ink' }], { x, y: [y0, y1], xt: tick(x[0], x[1], 5), yt: tick(y0, y1, step(y0, y1)), fx: v => v + '°', fy: v => pc(v, 0), title: 'Cone half angle', dots: [[R.c.cone, R.recovery]] }); $('tn').textContent = 'A blunt cone wastes pressure in its own shock. A slim one leaves too much for the last shock.';
    } else {
      const p = [1, 2, 3, 4, 5].map(n => { try { return [n, P.analyse(S.M, ramps(S.M, n, S.mode), S.mode).recovery]; } catch { return null; } }).filter(Boolean), v = p.map(q => q[1]), y0 = Math.max(0, Math.min(...v, S.need / 100) - .05), y1 = Math.min(1, Math.max(...v, S.need / 100) + .05);
      $('th').textContent = 'How many ramps?'; plot('pd', [{ p, c: '--ink' }], { x: [.8, 5.2], y: [y0, y1], xt: [1, 2, 3, 4, 5], yt: tick(y0, y1, step(y0, y1)), fx: v => v, fy: v => pc(v, 0), title: 'Number of ramps', dots: [[S.n, R.recovery]], rule: S.need / 100 }); $('meetbox').hidden = false; $('meet').textContent = 'Find the fewest ramps'; $('tn').textContent = 'Each extra ramp gains less than the one before, and adds a hinge and a seal.';
    }
  }
  function meet() {
    const goal = S.need / 100; say('');
    if (S.type === 's') { let L = Math.max(R.D, R.off / .55), hit = null; for (let i = 0; i <= 120 && !hit; i++) { const q = { ...S, L: L + i * R.D * .1 }; try { if (duct(q, 40).recovery >= goal + 2e-5) { parts(q, duct(q, 40)); hit = q.L; } } catch { /* too short */ } } if (hit) act(() => { S.L = Math.ceil(hit / 5) * 5; }, `Length set to ${mm(Math.ceil(hit / 5) * 5)} mm.`); else say(`No length up to 13 throat diameters reaches ${S.need}%. Reduce the offset or the throat Mach number.`); }
    else { const n = [1, 2, 3, 4, 5].find(n => { try { return P.analyse(S.M, ramps(S.M, n, S.mode), S.mode).recovery >= goal; } catch { return false; } }); if (n) act(() => { S.n = n; S.custom = null; }, `Set to ${n} ramp${n > 1 ? 's' : ''}.`); else say(`Even 5 ramps don't reach ${S.need}% at Mach ${S.M}.`); }
  }

  // ---------- events ----------
  const say = t => { $('note').textContent = t; clearTimeout(hush); if (t) hush = setTimeout(() => { $('note').textContent = ''; }, 6000); }, act = (fn, t = '') => { fn(); commit(); say(t); render(); };
  $('types').addEventListener('click', e => { const t = e.target.closest('button')?.dataset.t; if (!t || t === S.type) return; act(() => { const was = S.type; flown[was] = { M: S.M, h: S.h, need: S.need }; S.type = t; viewer?.enter(); const [a, b] = LIMIT[t]; if (S.M < a || S.M > b) { S.M = sub(t) ? .8 : 2.2; S.h = sub(t) ? 11 : 16; } if (sub(was) !== sub(t)) S.need = sub(t) ? 97 : Math.floor(P.mil(S.M) * 100); if (flown[t]) Object.assign(S, flown[t]); if (t === 's' && !S.off) S.off = Math.round(S.L * .2); }); });
  const typed = (e, final) => { const k = e.target.id.replace(/-r$/, ''); if (!FIELD[k]) return; let v = parseFloat(e.target.value); const [, , a, b] = FIELD[k], lo = k === 'M' ? LIMIT[S.type][0] : a, hi = k === 'M' ? LIMIT[S.type][1] : b; if (!Number.isFinite(v) || !final && (v < lo || v > hi)) { if (final) e.target.value = S[k]; return; } S[k] = Math.min(hi, Math.max(lo, v)); if (final && (v < lo || v > hi)) say(`${FIELD[k][0]} goes from ${lo} to ${hi}${FIELD[k][1] && ' ' + FIELD[k][1]}, so it is set to ${S[k]}.`); if (final) { commit(); if (e.target.type === 'number') e.target.value = S[k]; } render(); };
  document.addEventListener('input', e => typed(e, false)); document.addEventListener('change', e => typed(e, true));
  $('kinds').addEventListener('click', e => { if (e.target.dataset.k) act(() => { S.kind = e.target.dataset.k; }); }); $('modes').addEventListener('click', e => { if (e.target.dataset.m) act(() => { S.mode = e.target.dataset.m; S.custom = null; }); });
  $('less').addEventListener('click', () => act(() => { S.n--; S.custom = null; })); $('more').addEventListener('click', () => act(() => { S.n++; S.custom = null; })); $('meet').addEventListener('click', meet); $('best').addEventListener('click', () => act(() => { S.custom = null; }));
  $('ex').addEventListener('change', e => { const x = EX[e.target.value]; e.target.value = ''; if (x) act(() => { S = { ...x[1] }; }); });
  $('undo').addEventListener('click', () => { if (hist.length) { saved = hist.pop(); S = JSON.parse(saved); say(''); render(); } });
  $('views').addEventListener('click', e => { const v = e.target.dataset.v; if (!v) return; view = v; viewer?.mode(v); for (const b of $('views').children) b.setAttribute('aria-pressed', b.dataset.v === v); });
  $('zin').addEventListener('click', () => viewer?.zoom(1.25)); $('zout').addEventListener('click', () => viewer?.zoom(.8)); $('home').addEventListener('click', () => viewer?.home());
  // ---------- files ----------
  const EXPORT = 'mostlysubsonic-export', file = k => `mostlysubsonic_${{ s: 's-duct', straight: 'straight', cone: 'spike', ramp: 'ramp' }[S.type]}_${k}_${X.unit}`;
  let X = { unit: 'mm', shape: 'inlet', split: false, half: false, tail: 0, far: 10, pts: 101 };
  try { const o = JSON.parse(localStorage[EXPORT]); if (Cad.UNITS[o.unit] && ['inlet', 'air', 'both', 'around', 'filled'].includes(o.shape) && o.tail >= 0 && o.far >= 3 && o.far <= 50 && o.pts >= 5 && o.pts <= 1001) X = { ...X, ...o }; } catch { /* first visit */ }
  const ABOUT = { inlet: 'The hollow part itself, with its real wall thickness.', air: 'The passage as one solid, from the front of the lip to the outlet. Air pulled in from around the lip needs the shape two along.', both: 'The part and the air inside it as separate bodies. Their faces match exactly, so they can share a mesh.', around: 'One air body from the outer boundary, over the lip and down to the outlet. For CFD of the lip and the spilled air.', filled: 'The outside shape with the opening closed. Use it to cut a space in an aircraft model.' };
  const unit = () => Cad.UNITS[X.unit], made = () => Cad.bodies(P3, X), scaled = list => list.map(b => Cad.scale(b, unit().k)), count = n => n === 1 ? '1 body' : `${n} bodies`;
  function choices() {
    const u = unit(), spike = S.type === 'cone', part = X.shape === 'inlet' || X.shape === 'both', put = (id, v) => { if (document.activeElement !== $(id)) $(id).value = v; }, on = (box, f) => { for (const b of $(box).children) b.setAttribute('aria-pressed', f(b)); };
    for (const e of document.querySelectorAll('.unit')) e.value = X.unit; on('shapes', b => b.dataset.s === X.shape); on('half', b => !!+b.dataset.h === X.half); on('split', b => !!+b.dataset.b === (X.split || spike));
    $('split').hidden = !part; $('split').children[0].disabled = spike; $('tail-w').hidden = X.shape === 'inlet' || X.shape === 'filled' || X.shape === 'around' && S.type === 'ramp'; $('far-w').hidden = X.shape !== 'around'; $('duct-row').hidden = !sub(S.type); const bent = S.type === 's' && X.shape === 'around'; $('turn-row').hidden = S.type === 'ramp'; $('turn-dxf').disabled = $('turn-csv').disabled = bent || !P3; $('turn-say').textContent = bent ? 'The air around a bent duct can\'t be straightened. Choose another shape above' : S.type === 's' ? 'Half section of the shape above, to turn about y = 0. It is straightened, because one revolve can\'t make the bend' : 'Half section of the shape above, to turn about y = 0'; $('spline-name').textContent = S.type === 's' ? 'S-duct spline' : 'Duct spline';
    put('tail', +(X.tail * u.k).toPrecision(6)); $('tail-w').querySelector('i').textContent = X.unit; put('far', X.far); put('pts', X.pts);
    $('shape-say').textContent = ABOUT[X.shape] + (spike && part ? ' Nothing joins a spike to its cowl until you add struts, so they stay two bodies.' : '') + (X.shape === 'around' && S.type === 'ramp' ? ' The passage opens into the air behind the inlet, so no outlet face is set.' : '') + (X.half ? ' Cut down the middle, for a mesh with a symmetry plane.' : '');
    $('axes').textContent = `x runs along the flow, y is up and z is sideways. ${sub(S.type) ? 'Zero is the centre of the throat. The spline runs from the throat to the engine face.' : 'Zero is the tip.'} STL and XYZ files hold no unit, so set your CAD or mesher to ${u.name} first.${S.type === 's' ? ' To rebuild the bend, loft the circles in the STEP curves, or sweep along the centreline with the radius from the CSV.' : ''}`;
    try { localStorage[EXPORT] = JSON.stringify(X); } catch { /* storage is optional */ }
    if (!$('files').open || !P3) return; $('bc').innerHTML = flow().map(b => `<tr><td>${b[0]}</td><td>${typeof b[1] === 'number' ? (+b[1].toPrecision(5)).toLocaleString('en', { maximumFractionDigits: 4 }) : b[1]} ${b[2]}</td></tr>`).join('');
    const list = made(), names = [...new Set(list.flatMap(b => [...Cad.patches(b).keys()]))].map(n => n.replace(/_/g, ' ')), v = list.reduce((t, b) => t + Solid.volume(Cad.triangles(b)), 0), say = (x, n) => `${(+x.toPrecision(4)).toLocaleString('en')} ${n}`;
    const size = X.unit === 'in' ? say(v / 25.4 ** 3, 'in³') : X.unit === 'ft' ? say(v / 304.8 ** 3, 'ft³') : v >= 1e9 ? say(v / 1e9, 'm³') : say(v / 1e6, 'litres');
    $('made').textContent = `${count(list.length)}${list.length > 1 ? ` (${list.map(b => b.title.toLowerCase()).join(', ')})` : ''}, ${size}. Faces are named ${names.slice(0, -1).join(', ')} and ${names.at(-1)}.`;
  }
  const set = o => { X = { ...X, ...o }; choices(); };
  for (const e of document.querySelectorAll('.unit')) { e.innerHTML = Object.entries(Cad.UNITS).map(([k, u]) => `<option value="${k}">${u.name}</option>`).join(''); e.addEventListener('change', () => set({ unit: e.value })); }
  $('shapes').addEventListener('click', e => { const b = e.target.closest('button'); if (b) set({ shape: b.dataset.s }); }); $('split').addEventListener('click', e => { if (e.target.dataset.b) set({ split: !!+e.target.dataset.b }); }); $('half').addEventListener('click', e => { if (e.target.dataset.h) set({ half: !!+e.target.dataset.h }); });
  for (const [id, lo, hi, f] of [['tail', 0, 1e5, v => v / unit().k], ['far', 3, 50, v => v], ['pts', 5, 1001, Math.round]]) $(id).addEventListener('change', e => { const v = f(parseFloat(e.target.value)); if (Number.isFinite(v)) X[id] = Math.min(hi, Math.max(lo, v)); e.target.blur(); choices(); });
  const model3 = () => file(X.shape + (X.half ? '-half' : '')), text = (n, t, type = 'text/plain') => Solid.save(n, t, type);
  $('get-step').addEventListener('click', () => { const n = model3(); text(n + '.step', Cad.step(n, scaled(made()), X.unit)); });
  $('get-stl').addEventListener('click', () => Solid.save(model3() + '.stl', Cad.stl(scaled(made()), X.unit))); $('get-named').addEventListener('click', () => text(model3() + '_named.stl', Cad.stlNamed(scaled(made()))));
  const fine = () => { const n = X.pts - 1; return Duct.shape(S.L / R.D, R.off / R.D, R.ar, S.kind, n * Math.ceil(1600 / n)); }, points = () => Cad.stations(fine(), R.D, X.pts);
  $('duct-csv').addEventListener('click', () => text(file('duct-curve') + '.csv', Cad.stationsCSV(Cad.stations(fine(), R.D, X.pts, unit().k), X.unit), 'text/csv'));
  for (const k of ['centre', 'top', 'bottom']) $('duct-' + k).addEventListener('click', () => text(file('duct-' + k) + '.txt', Profile.xyz(points().map(Cad.CURVES[k]), unit())));
  $('duct-step').addEventListener('click', () => { const n = file('duct-curves'), f = Duct.shape(S.L / R.D, R.off / R.D, R.ar, S.kind, 400); text(n + '.step', Cad.stepCurves(n, Cad.stations(f, R.D, 401, unit().k), Cad.stations(fine(), R.D, Math.min(X.pts, 41), unit().k), X.unit)); });
  const halves = () => Cad.bodies(P3, { ...X, half: false }).map(b => [b.title, Cad.profile(b)]);
  $('turn-csv').addEventListener('click', () => text(file(X.shape + '-revolve') + '.csv', Profile.sectionCSV(halves(), unit()), 'text/csv')); $('turn-dxf').addEventListener('click', () => Solid.save(file(X.shape + '-revolve') + '.dxf', Profile.dxf(halves(), unit())));
  $('turn-step').addEventListener('click', () => { const n = file(X.shape + '-revolve'); text(n + '.step', Cad.stepProfile(n, Cad.bodies(P3, { ...X, half: false }).map(b => Cad.scale(b, unit().k)), X.unit)); });
  $('duct-plain').addEventListener('click', () => text(`${file('duct-centre').replace(/_\w+$/, '')}_fusion_cm.csv`, points().map(p => [p.x / 10, p.y / 10, 0].map(v => v.toFixed(6)).join(',')).join('\r\n') + '\r\n', 'text/csv'));
  const flow = () => { const a = R.a, duct = sub(S.type), T2 = a.Tt / P.ttT(R.M2), pt2 = a.pt * R.recovery; return [['Flight Mach number', S.M, ''], ['Altitude', S.h, 'km'], ['Outside static pressure', a.p, 'Pa'], ['Outside static temperature', a.T, 'K'], ['Airspeed', a.V, 'm/s'], ['Total pressure ahead', a.pt, 'Pa'], ['Total temperature', a.Tt, 'K'], ['Airflow', S.mdot, 'kg/s'], [duct ? 'Mach at the engine face' : 'Mach after the last shock', R.M2, ''], [`Total pressure ${duct ? 'at the engine face' : 'after the last shock'}`, pt2, 'Pa'], [`Static pressure ${duct ? 'at the engine face' : 'after the last shock'}`, pt2 / P.ttT(R.M2) ** 3.5, 'Pa'], [`Static temperature ${duct ? 'at the engine face' : 'after the last shock'}`, T2, 'K']]; };
  const six = v => typeof v === 'number' ? String(+v.toPrecision(6)) : v;
  $('sum').addEventListener('click', () => { const w = facts(S, R), q = v => `"${String(v).replace(/"/g, '""')}"`, used = Object.keys(FIELD).filter(k => k !== 'need' && (!FIELD[k][5] || FIELD[k][5].split(' ').includes(S.type)));
    text(`mostlysubsonic_${S.type === 's' ? 's-duct' : S.type === 'cone' ? 'spike' : S.type}_summary.csv`, [['Section', 'Item', 'Value', 'Unit'], ...used.map(k => ['Input', FIELD[k][0], S[k], FIELD[k][1]]), ...w.big.map(b => ['Result', b[0], b[1], '']), ...w.size.map(b => ['Size', b[0], six(b[1]), 'mm']), ...flow().map(b => ['Flow', b[0], six(b[1]), b[2]]), ...w.c.map(b => ['Check', b[1], b[2], ''])].map(r => r.map(q).join(',')).join('\r\n') + '\r\n', 'text/csv'); });
  $('png-types').addEventListener('click', () => saveChart($('pt'), 'Pressure recovery, shock losses only', 'inlet-types')); $('png-size').addEventListener('click', () => saveChart($('pd'), $('th').textContent, 'recovery'));
  const edge = () => Profile.lip(S, R, P3), lipOut = { csv: () => text(file('lip') + '.csv', Profile.lipCSV(edge(), S.type === 'ramp', unit()), 'text/csv'), dxf: () => { const p = edge(); Solid.save(file('lip') + '.dxf', Profile.dxf([['Inside', p.inside, true], ['Outside', p.outside, true]], unit())); }, xyz: () => text(file('lip') + '.txt', Profile.xyz(Profile.lipCurve(edge()), unit())) };
  for (const k in lipOut) for (const n of ['', '2']) $(`lip-${k}${n}`).addEventListener('click', lipOut[k]);
  $('csv').addEventListener('click', () => text(file('side-view') + '.csv', Profile.sectionCSV(Profile.section(S, P3), unit()), 'text/csv')); $('dxf').addEventListener('click', () => Solid.save(file('side-view') + '.dxf', Profile.dxf(Profile.section(S, P3), unit())));
  $('spline').addEventListener('click', () => { $('files').showModal(); choices(); $('duct-row').scrollIntoView({ block: 'center' }); $('duct-centre').focus(); });
  $('cad').addEventListener('click', () => { $('files').showModal(); choices(); }); $('files').addEventListener('click', e => { if (e.target === $('files')) $('files').close(); });
  $('link').addEventListener('click', async () => { const u = location.href.split('#')[0] + '#d=' + encodeURIComponent(JSON.stringify(S)); try { await navigator.clipboard.writeText(u); say('Link copied. It opens this exact design.'); } catch { say('Copying was blocked by the browser.'); } });
  $('deep').addEventListener('click', () => { try { const o = JSON.parse(localStorage['mostlysubsonic-shocks'] || '{}'); localStorage['mostlysubsonic-shocks'] = JSON.stringify({ S: { mode: S.mode, M: S.M, h: S.h, H: Math.min(2, Math.max(.05, +(R.H / 1000).toFixed(5))), f: 1, ramps: R.g.ramps.map(x => +x.toFixed(1)) }, kept: o.kept || [] }); location.href = 'shocks.html'; } catch { say('This browser is blocking storage, so the design could not be opened.'); } });

  if (innerWidth < 520) for (const d of document.querySelectorAll('.folds details')) d.open = false;
  $('req').innerHTML = RECORD.map(r => `<li><span class="tag">${r.passed ? 'Verified' : 'Failed'}</span><b>${r.id}</b> ${esc(r.text)}<span>${r.evidence.map(esc).join('. ')}.</span></li>`).join(''); const open = () => { if (location.hash === '#req') { $('req').closest('details').open = true; $('req').scrollIntoView(); } }; addEventListener('hashchange', open); open();
  $('tests').innerHTML = Duct.TESTS.map((t, i) => { const other = Duct.TESTS[1 - i], fit = (() => { let a = 0, b = 3; for (let k = 0; k < 40; k++) { const m = (a + b) / 2; if (Duct.analyse({ ...other.args, bend: m, n: 60 }).recovery > other.recovery) a = m; else b = m; } return a; })(), d = Duct.analyse({ ...t.args, bend: fit }), x = v => (v - .95) / .05 * 100 + '%';
    return `<div><h3>${t.name}</h3><div class="nums"><span><span class="big">${pc(t.recovery)}</span><small>measured</small></span><span><span class="big o">${pc(d.recovery)}</span><small>predicted</small></span></div><div class="gauge"><i class="h" style="left:${x(d.best)}"></i><i style="left:${x(t.recovery)}"></i><i class="o" style="left:${x(d.recovery)}"></i><span style="left:0;translate:0">95%</span><span style="left:${x(d.best)}">Without bend losses</span></div></div>`; }).join('');
  choices(); render(); if (badLink) say('That link is damaged, so this is your last design.'); const ro = new ResizeObserver(() => { clearTimeout(wait); wait = setTimeout(() => { charts(); lip(); }, 60); }); ro.observe($('pt'));
}
