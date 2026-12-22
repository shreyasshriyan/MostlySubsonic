/* The speed and altitude map: how one quantity changes over the flight range of this inlet type, and two slices through it.
   The numbers come from Sizing.flight. This file only draws. */
function Envelope(root) {
  const $ = k => root.querySelector('[data-e=' + k + ']'), short = v => v === 0 ? '0' : v >= 1000 ? (+v.toPrecision(3)).toLocaleString('en') : String(+v.toPrecision(v < 1 ? 2 : 3));
  // key: name, unit, scale from SI, which types
  const WHAT = { q: ['Dynamic pressure', 'kPa', 1e-3], Tt: ['Stagnation temperature', 'K', 1], pt: ['Stagnation pressure', 'kPa', 1e-3], Re: ['Reynolds number per metre', 'million', 1e-6], flow: ['Airflow through the lip', 'kg/s', 1], throat: ['Throat needed for your airflow', 'mm', 1, true], capture: ['Capture area needed for your airflow', 'm²', 1, false] };
  let S = null, R = null, pick = 'flow', byMach = false, limits = [0, 1.6], wait = 0;
  const duct = () => S.type === 's' || S.type === 'straight', top = () => duct() ? 20 : 40, soundAt = h => Physics.atmosphere(h * 1000).a;
  const val = (M, h) => M < limits[0] - 1e-9 || M > limits[1] + 1e-9 ? NaN : Sizing.flight(S, R, M, h)[pick] * WHAT[pick][2];
  /* Round levels. Evenly spaced when the range is short, 1-2-5 steps when it covers many sizes. */
  function levels(lo, hi) {
    if (lo > 0 && hi / lo < 25 || hi <= 0) { const raw = (hi - lo) / 8, m = 10 ** Math.floor(Math.log10(raw)), s = [1, 2, 2.5, 5, 10].find(k => k * m >= raw) * m, out = []; for (let v = Math.ceil(lo / s + 1e-9) * s; v < hi; v += s) out.push(+v.toPrecision(6)); return out; }
    const out = []; for (let e = Math.ceil(Math.log10(hi)); out.length < 9 && e > -12; e--) for (const k of [5, 2, 1]) { const v = k * 10 ** e; if (v < hi * .97 && v > lo && out.length < 9) out.push(+v.toPrecision(2)); } return out.reverse();
  }
  const STOPS = [[214, 244, 255], [51, 158, 242], [8, 33, 102]], colour = u => { const k = Math.min(1, Math.floor(u * 2)), f = u * 2 - k; return STOPS[k].map((v, i) => Math.round(v + (STOPS[k + 1][i] - v) * f)); };
  function draw() {
    if (!S || !R) return; const svg = $('map'), W = svg.clientWidth || 500, H = svg.clientHeight || 420, l = 46, b = 48, t = 12, r = 12, hTop = top(), vTop = limits[1] * (byMach ? 1 : soundAt(0)), X = v => l + v / vTop * (W - l - r), Y = h => H - b - h / hTop * (H - b - t), [name, unit] = WHAT[pick];
    const xMin = limits[0] * (byMach ? 1 : soundAt(11)) * .96, X0 = duct() ? 0 : xMin, X2 = v => l + (v - X0) / (vTop - X0) * (W - l - r), at = (x, h) => val(byMach ? x : x / soundAt(h), h);
    const nx = 72, ny = 48, G = Array.from({ length: ny + 1 }, (_, j) => Array.from({ length: nx + 1 }, (_, i) => at(X0 + (vTop - X0) * i / nx, hTop * j / ny))), flat = G.flat().filter(Number.isFinite), lo = Math.min(...flat), hi = Math.max(...flat), L = levels(lo, hi);
    // coloured bands
    const cw = 330, ch = 220, cv = document.createElement('canvas'); cv.width = cw; cv.height = ch; const c = cv.getContext('2d'), im = c.createImageData(cw, ch);
    for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) { const v = at(X0 + (vTop - X0) * (i + .5) / cw, hTop * (1 - (j + .5) / ch)); if (!Number.isFinite(v)) continue; let k = 0; while (k < L.length && v >= L[k]) k++; im.data.set([...colour(k / Math.max(1, L.length)), 255], (j * cw + i) * 4); } c.putImageData(im, 0, 0);
    let s = `<image href="${cv.toDataURL()}" x="${l}" y="${t}" width="${W - l - r}" height="${H - b - t}" preserveAspectRatio="none"/>`; const labels = [], dot = S.h <= hTop ? [X2(S.M * (byMach ? 1 : soundAt(S.h))), Y(S.h)] : null;
    L.forEach((v, k) => { // contour lines, one short piece for each grid cell
      const seg = []; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const q = [[i, j, G[j][i]], [i + 1, j, G[j][i + 1]], [i + 1, j + 1, G[j + 1][i + 1]], [i, j + 1, G[j + 1][i]]]; if (q.some(p => !Number.isFinite(p[2]))) continue; const hit = [];
        q.forEach((p, n) => { const o = q[(n + 1) % 4]; if (p[2] < v !== o[2] < v) { const u = (v - p[2]) / (o[2] - p[2]); hit.push([X2(X0 + (vTop - X0) * (p[0] + (o[0] - p[0]) * u) / nx), Y(hTop * (p[1] + (o[1] - p[1]) * u) / ny)]); } }); if (hit.length === 2) seg.push(hit); }
      if (!seg.length) return; s += `<path d="${seg.map(h => `M${h.map(p => p.map(z => z.toFixed(1)).join(' ')).join('L')}`).join('')}" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="1.3"/>`;
      let best = null; for (const [p] of seg) { if (p[0] < l + 34 || p[0] > W - r - 34 || p[1] < t + 16 || p[1] > H - b - 12 || dot && Math.abs(p[0] - dot[0]) < 34 && Math.abs(p[1] - dot[1]) < 20) continue; const near = Math.min(90, ...labels.map(o => Math.hypot((o[0] - p[0]) / 1.6, o[1] - p[1]))), mid = Math.abs((p[0] - l) / (W - l - r) + (H - b - p[1]) / (H - b - t) - 1) * 60, d = near - mid; if (near > 20 && (!best || d > best.d)) best = { p, d }; }
      if (best) { labels.push(best.p); best.p.push(short(v)); }
    });
    s += labels.map(p => `<text x="${p[0]}" y="${p[1] + 5}" text-anchor="middle" class="on">${p[2]}</text>`).join('');
    const ticks = (a, z, n) => { const raw = (z - a) / n, m = 10 ** Math.floor(Math.log10(raw)), d = [1, 2, 2.5, 5, 10].find(k => k * m >= raw) * m, q = []; for (let v = Math.ceil(a / d - 1e-9) * d; v <= z * 1.0001; v += d) q.push(+v.toFixed(6)); return q; };
    s += ticks(X0, vTop, W < 460 ? 4 : 7).map(v => `<text x="${X2(v)}" y="${H - b + 20}" text-anchor="middle">${v.toLocaleString('en')}</text>`).join('') + ticks(0, hTop, 5).map(h => `<text x="${l - 8}" y="${Y(h) + 5}" text-anchor="end">${h}</text>`).join('');
    s += `<text x="${(l + W - r) / 2}" y="${H - 6}" text-anchor="middle" class="ax">${byMach ? 'Flight Mach number' : 'Airspeed, m/s'}</text><text transform="translate(13 ${(t + H - b) / 2}) rotate(-90)" text-anchor="middle" class="ax">Altitude, km</text>`;
    const mx = S.M * (byMach ? 1 : soundAt(S.h)), inside = S.h <= hTop; if (inside) s += `<circle cx="${X2(mx)}" cy="${Y(S.h)}" r="8" fill="#ff5a1f" stroke="#fff" stroke-width="2.5"/>`; svg.innerHTML = s;
    const say = (M, h) => { const v = val(M, h); return Number.isFinite(v) ? `Mach ${M.toFixed(2)}, ${Math.round(M * soundAt(h)).toLocaleString('en')} m/s, ${h.toFixed(1)} km: ${short(v)} ${unit}` : ''; }, home = 'Your design. ' + say(S.M, S.h) + '.';
    const note = pick === 'flow' ? duct() ? ` The size stays fixed and the throat stays at Mach ${S.Mth.toFixed(2)}.` : ` The size stays fixed. Below Mach ${S.M.toFixed(2)} some air spills around the lip. Where the map is blank, a shock has detached.` : pick === 'throat' ? ` For ${S.mdot} kg/s at throat Mach ${S.Mth.toFixed(2)}.` : pick === 'capture' ? ` For ${S.mdot} kg/s with no spill.` : pick === 'Tt' && limits[1] > 2 ? ' Above about 800 K real air stays cooler than this.' : '';
    $('read').textContent = home + note;
    svg.onpointermove = e => { const q = svg.getBoundingClientRect(), x = X0 + (e.clientX - q.left - l) / (W - l - r) * (vTop - X0), h = (H - b - (e.clientY - q.top)) / (H - b - t) * hTop; if (h < 0 || h > hTop) return; const m = byMach ? x : x / soundAt(h); $('read').textContent = (say(m, h) || 'Outside the range of this inlet type') + '.'; }; svg.onpointerleave = () => { $('read').textContent = home + note; };
    svg.setAttribute('aria-label', `${name} against ${byMach ? 'Mach number' : 'airspeed'} and altitude. ${home}`);
    // slices through the design point
    const line = (el, pts, mark, xt, fx, title) => {
      const w = el.clientWidth || 400, hh = el.clientHeight || 190, a = 58, bb = 44, tt = 12, rr = 14, ys = pts.map(p => p[1]).concat(mark ? mark[1] : []).filter(Number.isFinite), y0 = Math.min(...ys) < Math.max(...ys) * .5 ? 0 : Math.min(...ys), y1 = Math.max(...ys), pad = (y1 - y0) * .08 || 1, Y0 = y0 && y0 - pad, Y1 = y1 + pad, x0 = pts[0][0], x1 = pts.at(-1)[0], px = v => a + (v - x0) / (x1 - x0) * (w - a - rr), py = v => hh - bb - (v - Y0) / (Y1 - Y0) * (hh - bb - tt);
      el.innerHTML = ticks(Y0, Y1, 4).map(v => `<line x1="${a}" x2="${w - rr}" y1="${py(v)}" y2="${py(v)}" stroke="var(--rule)"/><text x="${a - 8}" y="${py(v) + 5}" text-anchor="end">${short(v)}</text>`).join('') + xt(x0, x1).map(v => `<text x="${px(v)}" y="${hh - bb + 19}" text-anchor="middle">${fx(v)}</text>`).join('') + `<text x="${(a + w - rr) / 2}" y="${hh - 5}" text-anchor="middle" class="ax">${title}</text><path d="M${pts.filter(p => Number.isFinite(p[1])).map(p => `${px(p[0]).toFixed(1)} ${py(p[1]).toFixed(1)}`).join('L')}" fill="none" stroke="var(--ink)" stroke-width="2.5"/>` + (mark ? `<circle cx="${px(mark[0])}" cy="${py(mark[1])}" r="7" fill="var(--hot)" stroke="var(--fill)" stroke-width="2"/>` : '');
    }, n = 60, here = val(S.M, S.h), seq = f => Array.from({ length: n + 1 }, (_, i) => f(i / n));
    line($('mach'), seq(u => { const m = limits[0] + (limits[1] - limits[0]) * u; return [m, val(m, S.h)]; }), [S.M, here], (p, q) => ticks(p, q, 5), v => v, 'Flight Mach number'); $('mach-t').textContent = `${name}, ${unit}, at ${S.h} km`;
    line($('alt'), seq(u => [hTop * u, val(S.M, hTop * u)]), inside ? [S.h, here] : null, (p, q) => ticks(p, q, 5), v => v, 'Altitude, km'); $('alt-t').textContent = `${name}, ${unit}, at Mach ${S.M.toFixed(2)}`;
  }
  const soon = () => { clearTimeout(wait); wait = setTimeout(draw, 80); };
  $('what').addEventListener('change', e => { pick = e.target.value; draw(); }); $('axis').addEventListener('click', e => { if (!e.target.dataset.x) return; byMach = e.target.dataset.x === 'M'; for (const b of $('axis').children) b.setAttribute('aria-pressed', b === e.target); draw(); });
  $('png').addEventListener('click', () => saveChart($('map'), `${WHAT[pick][0]}, ${WHAT[pick][1]}`, 'flight-map'));
  $('csv').addEventListener('click', () => { // the whole table, every quantity
    const keys = Object.keys(WHAT).filter(k => WHAT[k][3] === undefined || WHAT[k][3] === duct()), rows = [['mach', 'altitude_km', 'airspeed_m_s', ...keys.map(k => `${k}_${{ q: 'Pa', Tt: 'K', pt: 'Pa', Re: 'per_m', flow: 'kg_s', throat: 'mm', capture: 'm2' }[k]}`)]];
    for (let h = 0; h <= top(); h += top() / 20) for (let i = 0; i <= 32; i++) { const M = limits[0] + (limits[1] - limits[0]) * i / 32, f = Sizing.flight(S, R, M, h); rows.push([M.toFixed(4), h, (M * soundAt(h)).toFixed(3), ...keys.map(k => Number.isFinite(f[k]) ? f[k].toPrecision(7) : '')]); } Solid.save('mostlysubsonic_flight-map.csv', rows.map(q => q.join(',')).join('\r\n') + '\r\n', 'text/csv'); });
  new ResizeObserver(soon).observe($('map'));
  return (s, r, lim) => {
    const type = s.type; if (!S || S.type !== type) { const d = type === 's' || type === 'straight', ok = k => WHAT[k][3] === undefined || WHAT[k][3] === d; if (!ok(pick)) pick = d ? 'throat' : 'capture'; $('what').innerHTML = Object.entries(WHAT).filter(([k]) => ok(k)).map(([k, w]) => `<option value="${k}">${w[0]}</option>`).join(''); $('what').value = pick; }
    S = { ...s }; R = r; limits = lim; root.style.opacity = r ? 1 : .35; soon();
  };
}
