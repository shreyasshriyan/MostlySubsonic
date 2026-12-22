// Runs the browser physics on a list of cases, for the Python parity test.
const P = require('../js/physics.js'), fs = require('fs');
const D = require('../js/duct.js'), C = require('../js/cone.js'), S = require('../js/solid.js'), Z = require('../js/sizer.js'), F = require('../js/profile.js');
const { jobs = [], opt = [], ducts = [], spikes = [], solids = null, asks = [], sharp = [], coords = null } = JSON.parse(fs.readFileSync(process.argv[2]));
/* An engine face and length that suit the airflow, so any request can be sized. */
function faceFor(q) { const a = Z.air(q), d = D.throatFor(q.mdot, .6, a.pt * (q.M > 1 ? P.normalShock(q.M).pt : 1), a.Tt) * 1000; return { face: d * 1.15, L: d * 4 }; }
/* Writes STEP and STL files of every inlet type to a folder and returns their volumes. */
function writeSolids(folder) {
  const out = {}, save = (name, step, tris) => { fs.writeFileSync(`${folder}/${name}.step`, step); fs.writeFileSync(`${folder}/${name}.stl`, Buffer.from(S.stl(tris))); out[name] = S.volume(tris); };
  const round = (name, part) => save(name, S.stepRound(name, [part]), S.roundTriangles(part));
  const lips = [{ cr: 1.3, li: 2, lo: 3, dh: .9 }, { cr: 1.05, li: 1, lo: 8, dh: .7 }, { cr: 1.6, li: 4, lo: 1, dh: .99 }], edges = [{ edge: .5, wedge: 6 }, { edge: 0, wedge: 15 }];
  for (const [i, [L, o, ar, kind, dia, wall]] of [[5, 1.34, 1.52, 'arcs', 204, 4], [3.55, 1.06, 1.4, 'cosine', 129, 3], [4, 0, 1.8, 'arcs', 600, 10]].entries()) for (const [k, lip] of lips.entries()) { const r = S.ductRings(D.shape(L, o, ar, kind), dia, wall, lip); round(`duct${i}_lip${k}`, S.ductWall(r)); if (!k) round(`duct${i}_air`, S.ductAir(r)); }
  for (const [i, M] of [1.5, 2.2, 4].entries()) { const k = S.spikeParts(C.best(M), 150, 4, edges[i % 2]); for (const n of ['spike', 'cowl', 'air']) round(`mach${M}_${n}`, k[n]); }
  for (const [i, [mode, M, ramps]] of [['ramjet', 3, [11.1, 13.1, 15.4]], ['scramjet', 6, [5.3, 6, 6.8]], ['ramjet', 2, [8]]].entries()) { const o = S.rampOutlines(P.analyse(M, ramps, mode).geometry, mode, 500, 10, edges[i % 2]); for (const n of ['ramp', 'cowl', 'side', 'air']) save(`${mode}${M}_${n}`, S.stepPrisms(n, [[n, o[n], -200, 200]]), S.prism(o[n], -200, 200)); }
  return out;
}
/* The coordinate files of one inlet of each type, with the volume of the solid they should describe. */
function writeCoords(folder) {
  const lip = { cr: 1.3, li: 2, lo: 3, dh: .9 }, edge = { edge: .5, wedge: 8 }, out = {};
  const rings = S.ductRings(D.shape(5, 0, 1.4, 'arcs'), 400, 5, lip), bent = S.ductRings(D.shape(5, 1.2, 1.4, 'arcs'), 400, 5, lip);
  const spike = S.spikeParts(C.best(2.2), 150, 4, edge), ramp = S.rampOutlines(P.analyse(3, [11.1, 13.1, 15.4], 'ramjet').geometry, 'ramjet', 500, 10, edge);
  const add = (type, r, k, volume) => {
    const q = { type, wall: 5, ...lip }, p = F.lip(q, r, k), s = F.section(q, k);
    fs.writeFileSync(`${folder}/${type}_side.dxf`, F.dxf(s)); fs.writeFileSync(`${folder}/${type}_lip.dxf`, F.dxf([['Inside', p.inside, true], ['Outside', p.outside, true]]));
    out[type] = { side: s, csv: F.sectionCSV(s), lip: F.lipCSV(p, type === 'ramp'), xyz: F.xyz(F.lipCurve(p)), inside: p.inside, outside: p.outside, volume };
  };
  const V = part => S.volume(S.roundTriangles(part)), W = n => S.volume(S.prism(ramp[n], -200, 200));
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
  sharp: sharp.map(([a, b]) => D.sharpLip(a, b)),
  solids: solids && writeSolids(solids),
  coords: coords && writeCoords(coords),
}));
