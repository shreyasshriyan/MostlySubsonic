// Runs the browser physics on a list of cases, for the Python parity test.
const P = require('../js/physics.js'), fs = require('fs');
const D = require('../js/duct.js'), C = require('../js/cone.js'), S = require('../js/solid.js'), Z = require('../js/sizer.js'), F = require('../js/profile.js'), K = require('../js/cad.js');
const { jobs = [], opt = [], ducts = [], spikes = [], solids = null, asks = [], sharp = [], coords = null, curves = null, refused = [], flights = [], sweeps = [] } = JSON.parse(fs.readFileSync(process.argv[2]));
/* An engine face and length that suit the airflow, so any request can be sized. */
function faceFor(q) { const a = Z.air(q), d = D.throatFor(q.mdot, .6, a.pt * (q.M > 1 ? P.normalShock(q.M).pt : 1), a.Tt) * 1000; return { face: d * 1.15, L: d * 4 }; }
/* Every inlet type, as parts() on the page builds them, with some extreme lips and edges. */
function inlets() {
  const lip = { cr: 1.3, li: 2, lo: 3, dh: .9 }, thin = { cr: 1.05, li: 1, lo: 8, dh: .7 }, fat = { cr: 1.6, li: 4, lo: 1, dh: .99 }, edge = { edge: .5, wedge: 6 }, sharp = { edge: 0, wedge: 15 };
  const duct = (L, o, ar, kind, D_, wall, l) => ({ rings: S.ductRings(D.shape(L, o, ar, kind, 1600), D_, wall, l) }), ramp = (mode, M, r, e) => ({ o: S.rampOutlines(P.analyse(M, r, mode).geometry, mode, 500, 10, e), z: 200, wall: 10 });
  return { nasa: duct(5, 1.34, 1.52, 'arcs', 204, 4, lip), m2129: duct(3.55, 1.06, 1.4, 'cosine', 129, 3, thin), straight: duct(4, 0, 1.8, 'arcs', 600, 10, fat), spike: { k: S.spikeParts(C.best(2.2), 150, 4, edge) }, spike4: { k: S.spikeParts(C.best(4), 150, 4, sharp) },
    ramjet: ramp('ramjet', 3, [11.1, 13.1, 15.4], edge), scramjet: ramp('scramjet', 6, [5.3, 6, 6.8], sharp) };
}
/* Writes every export choice to a folder and returns the volume of each body in cubic millimetres. */
function writeSolids(folder) {
  const out = {}, units = Object.keys(K.UNITS); let i = 0;
  for (const [n, k] of Object.entries(inlets())) for (const shape of ['inlet', 'air', 'both', 'around', 'filled']) for (const split of shape === 'inlet' || shape === 'both' ? [false, true] : [false]) for (const half of [false, true]) {
    const unit = units[i++ % units.length], name = [n, shape, split ? 'split' : 'one', half ? 'half' : 'whole'].join('_'), tail = shape === 'inlet' || shape === 'filled' ? 0 : 120, list = K.bodies(k, { shape, split, half, tail, far: 5 }).map(b => K.scale(b, K.UNITS[unit].k));
    fs.writeFileSync(`${folder}/${name}.step`, K.step(name, list, unit)); fs.writeFileSync(`${folder}/${name}.stl`, Buffer.from(K.stl(list, unit))); fs.writeFileSync(`${folder}/${name}_named.stl`, K.stlNamed(list));
    if (!half && !k.o) { const t = K.bodies(k, { shape, split, tail, far: 5 }).map(b => [b.title, K.profile(b)]); fs.writeFileSync(`${folder}/${name}_revolve.csv`, F.sectionCSV(t, K.UNITS[unit])); fs.writeFileSync(`${folder}/${name}_revolve.dxf`, F.dxf(t, K.UNITS[unit])); }
    out[name] = { unit, volumes: list.map(b => S.volume(K.triangles(b)) / K.UNITS[unit].k ** 3), faces: [...new Set(list.flatMap(b => [...K.patches(b).keys()]))] };
  }
  return out;
}
/* The duct curve files in every unit, and STEP solids and curves to compare them with. */
function writeCurves(folder, cases) {
  return cases.map(({ L, off, ar, kind, D: d }, i) => { const f = D.shape(L, off, ar, kind, 1600), out = {}; for (const [u, { k }] of Object.entries(K.UNITS)) { const p = K.stations(f, d, 101, k); out[u] = { csv: K.stationsCSV(p, u), centre: F.xyz(K.stations(f, d, 101).map(K.CURVES.centre), K.UNITS[u]) }; fs.writeFileSync(`${folder}/curve${i}_${u}.step`, K.stepCurves('curve', K.stations(D.shape(L, off, ar, kind, 400), d, 401, k), K.stations(f, d, 11, k), u)); }
    fs.writeFileSync(`${folder}/duct${i}.step`, K.step('duct', K.bodies({ rings: S.ductRings(f, d, 4, { cr: 1.3, li: 2, lo: 3, dh: .9 }) }, { shape: 'air' }))); return out; });
}
/* The coordinate files of one inlet of each type, with the volume of the solid they should describe. */
function writeCoords(folder) {
  const lip = { cr: 1.3, li: 2, lo: 3, dh: .9 }, edge = { edge: .5, wedge: 8 }, units = {}, out = { units };
  const rings = S.ductRings(D.shape(5, 0, 1.4, 'arcs'), 400, 5, lip), bent = S.ductRings(D.shape(5, 1.2, 1.4, 'arcs'), 400, 5, lip);
  const spike = S.spikeParts(C.best(2.2), 150, 4, edge), ramp = S.rampOutlines(P.analyse(3, [11.1, 13.1, 15.4], 'ramjet').geometry, 'ramjet', 500, 10, edge);
  const add = (type, r, k, volume) => {
    const q = { type, wall: 5, ...lip }, p = F.lip(q, r, k), s = F.section(q, k);
    fs.writeFileSync(`${folder}/${type}_side.dxf`, F.dxf(s)); fs.writeFileSync(`${folder}/${type}_lip.dxf`, F.dxf([['Inside', p.inside, true], ['Outside', p.outside, true]]));
    out[type] = { side: s, csv: F.sectionCSV(s), lip: F.lipCSV(p, type === 'ramp'), xyz: F.xyz(F.lipCurve(p)), inside: p.inside, outside: p.outside, volume };
  };
  const V = part => S.volume(S.roundTriangles(part)), W = n => S.volume(S.prism(ramp[n], -200, 200));
  for (const [u, unit] of Object.entries(K.UNITS)) { const q = { type: 's', wall: 5, ...lip }, k = { rings: bent }, p = F.lip(q, { D: 400 }, k); units[u] = { lip: F.lipCSV(p, false, unit), side: F.sectionCSV(F.section(q, k), unit), xyz: F.xyz(F.lipCurve(p), unit) }; fs.writeFileSync(`${folder}/unit_${u}.dxf`, F.dxf(F.section(q, k), unit)); }
  add('straight', { D: 400 }, { rings }, { wall: V(S.ductWall(rings)) }); add('s', { D: 400 }, { rings: bent }, { wall: V(S.ductWall(bent)) });
  add('cone', {}, { k: spike }, { spike: V(spike.spike), cowl: V(spike.cowl) }); add('ramp', {}, { o: ramp }, { ramp: W('ramp'), cowl: W('cowl') });
  return out;
}
console.log(JSON.stringify({
  jobs: jobs.map(j => {
    const { recovery, M2, p, T, ke, comp, contraction, ...r } = P.analyse(j.M, j.ramps, j.mode);
    let capture = null;
    try { capture = P.offDesign(j.M * 0.95, r, j.ramps, j.mode).capture; } catch (e) { if (!(e instanceof P.Detached)) throw e; }
    return { recovery, M2, p, T, ke, comp, contraction, capture };
  }),
  opt: opt.map(o => P.optimumRamps(o.M, o.n)),
  ducts: ducts.map(d => { const { recovery, best, M2, p2, mdot, choke } = D.analyse(d); return { recovery, best, M2, p2, mdot, choke }; }),
  spikes: spikes.map(M => { const { cone, beta, recovery, M1, M2, capture, gap } = C.best(M); return { cone, beta, recovery, M1, M2, capture, gap }; }),
  asks: asks.map(q => { const r = Z.solve({ L: 4000, off: 0, aspect: 1.2, Mth: .6, cr: 1.25, rough: 0, kind: 'arcs', n: 2, mode: 'ramjet', face: 1e5, ...q, ...(q.type === 'cone' || q.type === 'ramp' ? {} : faceFor(q)) }); return r.D ? { D: r.D } : { area: r.Rc ? Math.PI * (r.Rc / 1000) ** 2 : r.W * r.H / 1e6 }; }),
  refused: refused.map(q => { try { Z.solve({ L: 2000, face: 600, off: 0, type: 'straight', rough: 0, kind: 'arcs', ...q }); return ''; } catch (e) { return e.message; } }),
  sweeps: sweeps.map(({ q, at }) => { const r = Z.solve(q); return { D: r.D, at: at.map(([c, corrected]) => { try { return Z.fixed(q, r, c, corrected); } catch { return null; } }) }; }),
  flights: flights.map(({ q, at }) => { const r = Z.solve(q); return { size: r.D || [r.Rc, r.W, r.H], at: at.map(([M, h]) => Z.flight(q, r, M, h)) }; }),
  sharp: sharp.map(([a, b]) => D.sharpLip(a, b)),
  solids: solids && writeSolids(solids),
  coords: coords && writeCoords(coords),
  curves: curves && writeCurves(curves.folder, curves.cases),
}));
