// Runs the browser physics on a list of cases, for the Python parity test.
const P = require('../js/physics.js'), fs = require('fs');
const D = require('../js/duct.js'), C = require('../js/cone.js'), S = require('../js/solid.js'), Z = require('../js/sizer.js');
const { jobs = [], opt = [], ducts = [], spikes = [], solids = null, asks = [] } = JSON.parse(fs.readFileSync(process.argv[2]));
/* An engine face and length that suit the airflow, so any request can be sized. */
function faceFor(q) { const a = Z.air(q), d = D.throatFor(q.mdot, .6, a.pt * (q.M > 1 ? P.normalShock(q.M).pt : 1), a.Tt) * 1000; return { face: d * 1.15, L: d * 4 }; }
/* Writes STEP and STL files of every inlet type to a folder and returns their volumes. */
function writeSolids(folder) {
  const out = {}, save = (name, step, tris) => { fs.writeFileSync(`${folder}/${name}.step`, step); fs.writeFileSync(`${folder}/${name}.stl`, Buffer.from(S.stl(tris))); out[name] = S.volume(tris); };
  const round = (name, part) => save(name, S.stepRound(name, [part]), S.roundTriangles(part));
  for (const [i, [L, o, ar, kind, dia, wall]] of [[5, 1.34, 1.52, 'arcs', 204, 4], [3.55, 1.06, 1.4, 'cosine', 129, 3], [4, 0, 1.8, 'arcs', 600, 10]].entries()) { const r = S.ductRings(D.shape(L, o, ar, kind), dia, 1.25, wall); round(`duct${i}_wall`, S.ductWall(r)); round(`duct${i}_air`, S.ductAir(r)); }
  for (const M of [1.5, 2.2, 4]) { const k = S.spikeParts(C.best(M), 150, 4); for (const n of ['spike', 'cowl', 'air']) round(`mach${M}_${n}`, k[n]); }
  for (const [mode, M, ramps] of [['ramjet', 3, [11.1, 13.1, 15.4]], ['scramjet', 6, [5.3, 6, 6.8]]]) { const o = S.rampOutlines(P.analyse(M, ramps, mode).geometry, mode, 500, 10); for (const n of ['ramp', 'cowl', 'side', 'air']) save(`${mode}_${n}`, S.stepPrisms(n, [[n, o[n], -200, 200]]), S.prism(o[n], -200, 200)); }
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
  solids: solids && writeSolids(solids),
}));
