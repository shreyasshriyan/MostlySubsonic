/* Subsonic S-duct physics. Mirrors mostlysubsonic/duct.py, where the sources are listed. */
const Duct = (() => {
  const P = typeof Physics !== 'undefined' ? Physics : require('./physics.js');
  const { sin, cos, atan, sqrt, log10, PI, abs } = Math, R = 287.05287, BEND = 0.5051;
  class Choked extends Error {}
  const flow = (M, g = 1.4) => sqrt(g) * M * P.ttT(M, g) ** (-(g + 1) / (2 * (g - 1)));
  const ptP = (M, g = 1.4) => P.ttT(M, g) ** (g / (g - 1));
  function subsonicMach(F, g = 1.4) {
    if (F > flow(1, g) * (1 + 1e-12)) throw new Choked('The duct is choked');
    let lo = 0, hi = 1; for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (flow(mid, g) < F) lo = mid; else hi = mid; } return (lo + hi) / 2;
  }
  const viscosity = T => 1.716e-5 * (T / 273.15) ** 1.5 * (273.15 + 110.4) / (T + 110.4);
  const friction = (Re, rough) => Re < 2300 ? 64 / Re : (-1.8 * log10((rough / 3.7) ** 1.11 + 6.9 / Re)) ** -2;

  /* Centreline and radius in throat diameters. a is the angle of the centreline. */
  function shape(length, offset, ar, kind = 'arcs', n = 200) {
    const r1 = .5, r2 = .5 * sqrt(ar), half = 2 * atan(offset / length), out = []; let s = 0;
    for (let i = 0; i <= n; i++) {
      const u = i / n; let x = u * length, y = 0, a = 0, k = 3 * u ** 2 - 2 * u ** 3;
      if (kind === 'cosine') { y = offset / 2 * (1 - cos(PI * u)); a = atan(PI / 2 * offset / length * sin(PI * u)); k = 3 * (1 - u) ** 4 - 4 * (1 - u) ** 3 + 1; }
      else if (offset) { const rad = length / (2 * sin(half)), first = u <= .5; a = 2 * half * (first ? u : 1 - u); x = first ? rad * sin(a) : length - rad * sin(a); y = first ? rad * (1 - cos(a)) : offset - rad * (1 - cos(a)); }
      if (i) s += Math.hypot(x - out[i - 1].x, y - out[i - 1].y);
      out.push({ x, y, r: r1 + (r2 - r1) * k, s, a });
    }
    return out;
  }
  /* Tightest radius of the centreline, in throat diameters. */
  const bendRadius = (length, offset, kind) => !offset ? Infinity : kind === 'cosine' ? 2 / offset * (length / PI) ** 2 : length / (2 * sin(2 * atan(offset / length)));

  function analyse({ throatMach, D, length, offset, ar, pt, Tt, kind = 'arcs', rough = 0, bend = BEND, g = 1.4, n = 200 }) {
    const pts = shape(length, offset, ar, kind, n), F = flow(throatMach, g), mdot = F * PI * D * D / 4 * pt / sqrt(R * Tt);
    const q1 = g / 2 * throatMach ** 2 / ptP(throatMach, g), turn = Math.max(...pts.map(p => p.a)), lost = bend * turn ** 2 * q1, total = pts.at(-1).s;
    const slope = (p, r, extra) => { const M = subsonicMach(F / (p * 4 * r * r), g), d = 2 * r * D, Re = 4 * mdot / (PI * d * viscosity(Tt / P.ttT(M, g))); return -g / 2 * M * M * p * friction(Re, rough / d) / (2 * r) - extra; };
    const run = extra => { let p = 1; return pts.map((q, i) => { if (i) { const h = q.s - pts[i - 1].s, k1 = slope(p, pts[i - 1].r, extra), k2 = slope(p + h * k1, q.r, extra); p += h * (k1 + k2) / 2; } const M = subsonicMach(F / (p * 4 * q.r * q.r), g); return { s: q.s, M, pt: p, p: p / ptP(M, g) }; }); };
    const best = run(0), estimate = run(lost / total), end = estimate.at(-1);
    return { mdot, choke: mdot * flow(1, g) / F, recovery: end.pt, M2: end.M, p2: end.p, best: best.at(-1).pt, turn: turn * 180 / PI, lines: { best, estimate }, shape: pts, Re: 4 * mdot / (PI * D * viscosity(Tt / P.ttT(throatMach, g))) };
  }
  /* Throat diameter in metres that passes mdot at the chosen throat Mach number. */
  const throatFor = (mdot, M, pt, Tt) => sqrt(4 * mdot * sqrt(R * Tt) / (PI * flow(M) * pt));
  function machFor(mdot, D, pt, Tt) {
    const A = PI * D * D / 4;
    try { return subsonicMach(mdot * sqrt(R * Tt) / (A * pt)); } catch { throw new Choked(`This throat passes ${+(flow(1) * A * pt / sqrt(R * Tt)).toPrecision(3)} kg/s at most`); }
  }
  /* Recovery just inside a perfectly sharp lip, from a momentum balance (NACA Report 1193). */
  const sharpLip = (M0, M1, g = 1.4) => { if (M1 <= M0) return 1; const t = P.ttT(M1, g) / P.ttT(M0, g); return Math.min(1, t ** (g / (g - 1)) / (1 + g * M1 * M1 - g * M0 * M1 * sqrt(t))); };
  const TESTS = [
    { name: 'NASA S-duct', recovery: .9671, dc60: .4155, args: { throatMach: .6, D: .2042, length: 5, offset: 1.3397, ar: (12.57 / 10.21) ** 2, pt: 111300, Tt: 296, kind: 'arcs' } },
    { name: 'RAE M2129', recovery: .9744, dc60: .313, args: { throatMach: .588, D: .1288, length: 457.2 / 128.8, offset: 137.16 / 128.8, ar: (152.4 / 128.8) ** 2, pt: 105139.5, Tt: 293.7, kind: 'cosine' } }];
  return { Choked, flow, ptP, subsonicMach, viscosity, friction, shape, bendRadius, analyse, throatFor, machFor, sharpLip, TESTS, BEND, R };
})();
if (typeof module !== 'undefined') module.exports = Duct;
