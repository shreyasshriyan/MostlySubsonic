/* Spike inlet physics. Mirrors mostlysubsonic/cone.py, where the sources are listed. */
const Cone = (() => {
  const P = typeof Physics !== 'undefined' ? Physics : require('./physics.js');
  const { sin, cos, tan, asin, atan2, sqrt, PI } = Math, rad = d => d * PI / 180, deg = r => r * 180 / PI;
  function field(M0, beta, g = 1.4, n = 120) {
    const b = rad(beta), d = rad(P.theta(M0, beta, g)), M2 = P.normalShock(M0 * sin(b), g).M / sin(b - d), v = (2 / ((g - 1) * M2 * M2) + 1) ** -.5;
    let y = [v * cos(b - d), -v * sin(b - d)], t = b, h = -b / n;
    const f = (t, r, w) => { const a = (g - 1) / 2 * (1 - r * r - w * w); return [w, (w * w * r - a * (2 * r + w / tan(t))) / (a - w * w)]; };
    const ray = (t, r, w) => { const q = r * r + w * w; return [deg(t), sqrt(2 / (g - 1) * q / (1 - q)), deg(t + atan2(w, r))]; }, out = [ray(b, ...y)];
    while (t + h > 1e-3) {
      const a = f(t, ...y), b1 = f(t + h / 2, y[0] + h / 2 * a[0], y[1] + h / 2 * a[1]), c = f(t + h / 2, y[0] + h / 2 * b1[0], y[1] + h / 2 * b1[1]), e = f(t + h, y[0] + h * c[0], y[1] + h * c[1]);
      const z = [0, 1].map(i => y[i] + h / 6 * (a[i] + 2 * b1[i] + 2 * c[i] + e[i]));
      if (z[1] >= 0) { if (h > -1e-9) { out.push(ray(t, ...y)); return out; } h /= 2; continue; } // land on the surface
      t += h; y = z; out.push(ray(t, ...y));
    }
    return out;
  }
  function shockAngle(M0, cone, g = 1.4) {
    let lo = deg(asin(1 / M0)) + 1e-3, hi = P.betaMax(M0, g);
    if (field(M0, hi, g).at(-1)[0] < cone) throw new P.Detached(`A ${cone.toFixed(1)}° cone is too blunt for Mach ${M0.toFixed(2)}`);
    for (let i = 0; i < 45; i++) { const mid = (lo + hi) / 2; if (field(M0, mid, g).at(-1)[0] < cone) lo = mid; else hi = mid; }
    return (lo + hi) / 2;
  }
  function analyse(M0, beta, g = 1.4) {
    const rays = field(M0, beta, g), ptShock = P.normalShock(M0 * sin(rad(beta)), g).pt, cone = rad(rays.at(-1)[0]), lip = [1 / tan(rad(beta)), 1], along = lip[0] * cos(cone) + lip[1] * sin(cone), foot = [along * cos(cone), along * sin(cone)];
    const pts = rays.map(([ray, M, flow]) => { const t = rad(ray), d = along / cos(t - cone); return [d * cos(t), d * sin(t), M, rad(flow)]; });
    if (Math.min(...pts.map(p => p[2])) <= 1) throw new P.Detached('The flow on the cone is subsonic');
    const flux = M => ptShock * M / M0 * (P.ttT(M0, g) / P.ttT(M, g)) ** ((g + 1) / (2 * (g - 1))); let m = 0, mM = 0, mpt = 0;
    for (let i = 1; i < pts.length; i++) {
      const [x0, r0, Ma, fa] = pts[i - 1], [x1, r1, Mb, fb] = pts[i], dx = x1 - x0, dr = r1 - r0, part = PI * (r0 + r1) * (flux(Ma) * (-dr * cos(fa) + dx * sin(fa)) + flux(Mb) * (-dr * cos(fb) + dx * sin(fb))) / 2;
      m += part; mM += part * (Ma + Mb) / 2; mpt += part * (P.normalShock(Ma, g).pt + P.normalShock(Mb, g).pt) / 2;
    }
    return { cone: deg(cone), beta, lip, foot, gap: Math.hypot(lip[0] - foot[0], lip[1] - foot[1]), rays, M1: mM / m, surfaceMach: rays.at(-1)[1], capture: m / PI, recovery: ptShock * mpt / m, ptShock, M2: P.normalShock(mM / m, g).M };
  }
  function best(M0, g = 1.4) {
    let top = 0, at = null; // near Mach 1.3 the best cone sits at the edge of what is possible
    const rec = b => { try { const r = analyse(M0, b, g).recovery; if (r > top) { top = r; at = b; } return r; } catch { return 0; } }; let a = deg(asin(1 / M0)) + .01, b = P.betaMax(M0, g); const r = (sqrt(5) - 1) / 2;
    for (let i = 0; i < 40; i++) { const c = b - r * (b - a), d = a + r * (b - a); if (rec(c) > rec(d)) b = d; else a = c; }
    if (at === null) throw new P.Detached(`No spike works at Mach ${M0.toFixed(2)}`);
    return analyse(M0, at, g);
  }
  /* Share of the stream ahead of the lip that a fixed spike catches below its design Mach number. The shock then passes
     ahead of the lip, so the streamline that meets the lip is traced back through the cone flow to the shock. */
  function capture(M0, design, g = 1.4) {
    if (M0 >= design.M) return 1;
    const beta = shockAngle(M0, design.cone, g), rays = field(M0, beta, g); let [x, y] = design.lip, h = .01, n = 0;
    const flow = (x, y) => { const t = deg(atan2(y, x)); if (t >= rays[0][0]) return rays[0][2]; let i = 1; while (i < rays.length - 1 && rays[i][0] > t) i++; const [a, , fa] = rays[i - 1], [b, , fb] = rays[i]; return fa + (fb - fa) * (a - t) / (a - b || 1); };
    while (deg(atan2(y, x)) < beta && n++ < 4000) { const f = rad(flow(x, y)), k = rad(flow(x - h / 2 * cos(f), y - h / 2 * sin(f))), u = x - h * cos(k), v = y - h * sin(k); if (deg(atan2(v, u)) > beta && h > 1e-6) { h /= 2; continue; } x = u; y = v; if (h <= 1e-6) break; }
    if (rays.some(r => r[1] <= 1)) throw new P.Detached('The flow on the cone is subsonic');
    return (y / design.lip[1]) ** 2;
  }
  return { field, shockAngle, analyse, best, capture };
})();
if (typeof module !== 'undefined') module.exports = Cone;
