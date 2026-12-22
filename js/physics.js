/* Mostly Subsonic physics for the browser. Mirrors the Python package function by function;
   tests/test_inlets.py::test_web_version_matches checks that both give the same numbers. */
const Physics = (() => {
  const { sin, cos, tan, asin, atan, sqrt, exp, PI } = Math, rad = d => d * PI / 180, deg = r => r * 180 / PI;
  class Detached extends Error {}

  const ttT = (M, g = 1.4) => 1 + (g - 1) / 2 * M * M;
  const areaRatio = (M, g = 1.4) => (2 / (g + 1) * ttT(M, g)) ** ((g + 1) / (2 * (g - 1))) / M;

  function normalShock(M1, g = 1.4) {
    const m = M1 * M1, p = 1 + 2 * g / (g + 1) * (m - 1), r = (g + 1) * m / ((g - 1) * m + 2);
    return { M: sqrt((1 + (g - 1) / 2 * m) / (g * m - (g - 1) / 2)), p, T: p / r,
      pt: r ** (g / (g - 1)) * p ** (-1 / (g - 1)) };
  }
  function theta(M, beta, g = 1.4) {
    const b = rad(beta);
    return deg(atan(2 / tan(b) * ((M * sin(b)) ** 2 - 1) / (M * M * (g + cos(2 * b)) + 2)));
  }
  function betaMax(M, g = 1.4) {
    const m = M * M;
    return deg(asin(sqrt(((g + 1) / 4 * m - 1 + sqrt((g + 1) * ((g + 1) * m * m / 16 + (g - 1) * m / 2 + 1))) / (g * m))));
  }
  function betaWeak(M, th, g = 1.4) {
    if (M <= 1) throw new Detached('The flow is no longer supersonic');
    let lo = deg(asin(1 / M)), hi = betaMax(M, g);
    const most = theta(M, hi, g);
    if (th > most) throw new Detached(`Mach ${M.toFixed(2)} can turn ${most.toFixed(1)}° at most, and this asks for ${th.toFixed(1)}°`);
    for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (theta(M, mid, g) < th) lo = mid; else hi = mid; }
    return (lo + hi) / 2;
  }
  function obliqueShock(M1, th, g = 1.4) {
    const beta = betaWeak(M1, th, g), n = normalShock(M1 * sin(rad(beta)), g);
    return { ...n, M: n.M / sin(rad(beta - th)), beta };
  }

  const R = 287.05287, LAYERS = [[0, 288.15, 101325, -6.5e-3], [11000, 216.65, 22632.06, 0], [20000, 216.65, 5474.889, 1e-3], [32000, 228.65, 868.0187, 2.8e-3]];
  function atmosphere(h) {
    const [h0, T0, p0, L] = LAYERS.filter(l => l[0] <= h).pop(), T = T0 + L * (h - h0);
    const p = L ? p0 * (T / T0) ** (-9.80665 / (R * L)) : p0 * exp(-9.80665 * (h - h0) / (R * T0));
    return { T, p, rho: p / (R * T), a: sqrt(1.4 * R * T) };
  }

  const keEfficiency = (M0, pr, g = 1.4, Tt = 1) => 1 - 2 / ((g - 1) * M0 * M0) * (Tt * pr ** (-(g - 1) / g) - 1);
  const compressionEfficiency = (M0, pr, Tr, g = 1.4, Tt = 1) => 1 - (g - 1) / 2 * M0 * M0 * (1 - keEfficiency(M0, pr, g, Tt)) / (Tr - 1);
  const mil = M => M <= 1 ? 1 : M <= 5 ? 1 - 0.075 * (M - 1) ** 1.35 : 800 / (M ** 4 + 935);

  function march(M0, ramps, mode, g = 1.4) {
    const out = [{ name: 'Freestream', M: M0, p: 1, T: 1, pt: 1, angle: 0, beta: null }];
    const last = () => out[out.length - 1];
    const add = (name, s, angle, beta) => { const l = last(); out.push({ name, M: s.M, p: l.p * s.p, T: l.T * s.T, pt: l.pt * s.pt, angle, beta }); };
    ramps.forEach((th, i) => { const s = obliqueShock(last().M, th, g); add('Ramp ' + (i + 1), s, last().angle + th, s.beta); });
    if (last().M <= 1) throw new Detached('The flow is subsonic before it reaches the cowl');
    if (mode === 'ramjet') add('Normal shock', normalShock(last().M, g), last().angle, 90);
    else { const s = obliqueShock(last().M, last().angle, g); add('Cowl shock', s, 0, s.beta); if (s.M <= 1) throw new Detached('The flow is subsonic after the cowl shock, so it does not stay supersonic'); }
    return out;
  }
  function meet(P, a, Q, b) {
    const ca = cos(rad(a)), sa = sin(rad(a)), cb = cos(rad(b)), sb = sin(rad(b));
    const t = ((Q[0] - P[0]) * sb - (Q[1] - P[1]) * cb) / (ca * sb - sa * cb);
    return [P[0] + t * ca, P[1] + t * sa];
  }
  const dist = (P, Q) => Math.hypot(P[0] - Q[0], P[1] - Q[1]);
  function geometry(st, mode) {
    const r = st.slice(1, -1), lip = [1 / tan(rad(r[0].beta)), 1], corners = [[0, 0]];
    for (let i = 1; i < r.length; i++) corners.push(meet(corners[i - 1], r[i - 1].angle, lip, r[i - 1].angle + r[i].beta));
    const end = corners[corners.length - 1], a = r[r.length - 1].angle, foot = meet(end, a, lip, a + 90);
    if (mode === 'ramjet') return { lip, corners, shoulder: foot, throat: dist(lip, foot), entry: dist(lip, foot) };
    const shoulder = meet(end, a, lip, a - st[st.length - 1].beta);
    return { lip, corners, shoulder, throat: lip[1] - shoulder[1], entry: dist(lip, foot) };
  }
  function analyse(M0, ramps, mode = 'ramjet', g = 1.4) {
    const stations = march(M0, ramps, mode, g), geo = geometry(stations, mode), e = stations[stations.length - 1];
    const r = { M0, ramps, mode, stations, geometry: geo, recovery: e.pt, M2: e.M, p: e.p, T: e.T, ke: keEfficiency(M0, e.pt, g),
      comp: compressionEfficiency(M0, e.pt, e.T, g), contraction: 1 / geo.throat };
    if (mode === 'scramjet') {
      r.internal = geo.entry / geo.throat;
      r.kantrowitz = areaRatio(normalShock(stations[stations.length - 2].M, g).M, g);
    }
    return r;
  }
  function equalStrength(M0, n, Mn, g) {
    let M = M0; const ths = [];
    for (let i = 0; i < n; i++) {
      if (M <= Mn) return null;
      const b = deg(asin(Mn / M));
      if (b > betaMax(M, g)) return null;
      const th = theta(M, b, g);
      M = normalShock(Mn, g).M / sin(rad(b - th)); ths.push(th);
    }
    return M > 1 ? ths : null;
  }
  function optimumRamps(M0, n, g = 1.4) {
    const rec = Mn => { const t = equalStrength(M0, n, Mn, g); return t ? march(M0, t, 'ramjet', g).pop().pt : 0; };
    const k = 200, grid = Array.from({ length: k - 1 }, (_, i) => 1 + (M0 - 1) * (i + 1) / k), v = grid.map(rec), i = v.indexOf(Math.max(...v));
    let a = grid[Math.max(i - 1, 0)], b = grid[Math.min(i + 1, k - 2)]; const r = (sqrt(5) - 1) / 2;
    for (let j = 0; j < 60; j++) { const c = b - r * (b - a), d = a + r * (b - a); if (rec(c) > rec(d)) b = d; else a = c; }
    return equalStrength(M0, n, (a + b) / 2, g);
  }
  function equalStrengthRamps(M0, n, total, g = 1.4) {
    let lo = 1, hi = M0;
    for (let i = 0; i < 80; i++) { const mid = (lo + hi) / 2, t = equalStrength(M0, n, mid, g); if (t && t.reduce((a, b) => a + b, 0) < total) lo = mid; else hi = mid; }
    return equalStrength(M0, n, lo, g);
  }
  function offDesign(M, design, ramps, mode = 'ramjet', g = 1.4) {
    const st = march(M, ramps, mode, g); let P = design.geometry.lip; const path = [P];
    for (let i = ramps.length; i > 0; i--) { const ahead = P[0]; P = meet(P, st[i].angle, design.geometry.corners[i - 1], st[i - 1].angle + st[i].beta);
      if (P[0] >= ahead + 1e-9) throw new Detached('The ramp shocks merge ahead of the cowl'); path.unshift(P); }
    return { M, recovery: st[st.length - 1].pt, capture: P[1], stations: st, path };
  }
  return { Detached, normalShock, analyse, march, offDesign, optimumRamps, equalStrengthRamps, atmosphere, keEfficiency, compressionEfficiency, mil, ttT, betaMax, theta };
})();
if (typeof module !== 'undefined') module.exports = Physics;
