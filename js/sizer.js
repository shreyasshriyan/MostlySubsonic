/* Turns requirements into a sized inlet. No page code here, so the tests can run it. */
const Sizing = (() => {
  const node = typeof module !== 'undefined', P = node ? require('./physics.js') : Physics, D_ = node ? require('./duct.js') : Duct, C_ = node ? require('./cone.js') : Cone;
  const mm = x => x >= 1000 ? Math.round(x).toLocaleString('en') : +x.toFixed(x < 10 ? 2 : x < 100 ? 1 : 0) + '', sub = t => t === 's' || t === 'straight';
  const air = q => { const a = P.atmosphere(q.h * 1000), tt = P.ttT(q.M); return { ...a, V: q.M * a.a, Tt: a.T * tt, pt: a.p * tt ** 3.5 }; };
  function duct(q, n = 200) {
    const a = air(q), ns = q.M > 1 ? P.normalShock(q.M).pt : 1, pt = a.pt * ns, D = D_.throatFor(q.mdot, q.Mth, pt, a.Tt) * 1000, ar = (q.face / D) ** 2, off = q.type === 's' ? q.off : 0;
    if (ar < 1) throw new Error(`The throat would be ${mm(D)} mm, wider than the engine face. Raise the throat Mach number, use a bigger engine face or ask for less air`);
    if (q.L < D * .8) throw new Error(`That is less a duct than a ring. It is shorter than its throat is wide (${mm(D)} mm). Make it longer`);
    if (off > q.L * .6) throw new Error('The offset is more than 60% of the length. Make the duct longer or the offset smaller');
    const d = D_.analyse({ throatMach: q.Mth, D: D / 1000, length: q.L / D, offset: off / D, ar, pt, Tt: a.Tt, kind: q.kind, rough: q.rough * 1e-6, n });
    const stream = q.M > .01 ? q.mdot / (a.rho * a.V * Math.PI * (D / 2000) ** 2 * q.cr) : Infinity;
    // Faster than sound, no air can be drawn in from around the lip, so the lip has to be at least as big as the stream
    if (q.M > 1 && stream > 1) throw new Error(`At Mach ${q.M.toFixed(2)} this lip catches ${+(q.mdot / stream).toPrecision(3)} kg/s at most, because air can't be drawn in from the sides above Mach 1. Raise the lip area or lower the throat Mach number`);
    return { a, ns, D, ar, off, d, recovery: d.recovery * ns, best: d.best * ns, lip: D * Math.sqrt(q.cr), M2: d.M2, stream };
  }
  function ramps(M, n, mode) {
    if (mode === 'ramjet') return P.optimumRamps(M, n);
    for (const t of [18, 15, 12, 9, 6, 4]) { const r = P.equalStrengthRamps(M, n, t); try { P.analyse(M, r, mode); return r; } catch { /* too much turning */ } } throw new Error('No attached shocks at this Mach number');
  }
  function solve(q) {
    if (sub(q.type)) return duct(q);
    const a = air(q), area = q.mdot / (a.rho * a.V);
    if (q.type === 'cone') { const c = C_.best(q.M), Rc = Math.sqrt(area / Math.PI) * 1000; return { a, c, Rc, recovery: c.recovery, M2: c.M2 }; }
    const g = P.analyse(q.M, q.custom || ramps(q.M, q.n, q.mode), q.mode), H = Math.sqrt(area / q.aspect) * 1000; return { a, g, H, W: H * q.aspect, recovery: g.recovery, M2: g.M2 };
  }
  /* The air at another speed and altitude, what this inlet passes there, and the size it would need for the same airflow.
     Ducts keep their throat Mach number. Spikes and ramps take in all the air ahead of them. */
  function flight(q, r, M, h) {
    const a = air({ ...q, M, h }), out = { V: a.V, q: .5 * a.rho * a.V * a.V, Tt: a.Tt, pt: a.pt, Re: a.rho * a.V / D_.viscosity(a.T) };
    if (sub(q.type)) { const throat = D_.throatFor(q.mdot, q.Mth, a.pt * (M > 1 ? P.normalShock(M).pt : 1), a.Tt) * 1000; return { ...out, throat, flow: q.mdot * (r.D / throat) ** 2 }; }
    return { ...out, capture: q.mdot / (a.rho * a.V), flow: a.rho * a.V * (q.type === 'cone' ? Math.PI * r.Rc ** 2 : r.W * r.H) / 1e6 };
  }
  return { air, duct, ramps, solve, flight };
})();
if (typeof module !== 'undefined') module.exports = Sizing;
