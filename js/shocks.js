/* Mostly Subsonic shock design page. All physics lives in physics.js. */
{
  const $ = id => document.getElementById(id), P = Physics, KEY = 'mostlysubsonic-shocks';
  const sum = a => a.reduce((x, y) => x + y, 0), pc = (x, d = 1) => (x * 100).toFixed(d) + '%', esc = s => String(s).replace(/[&<>"]/g, c => `&#${c.charCodeAt()};`);
  const PRE = [
    { name: 'Mach 2 cruiser', mode: 'ramjet', M: 2, h: 17, H: 1, n: 2 },
    { name: 'Mach 3 ramjet', mode: 'ramjet', M: 3, h: 20, H: .5, n: 3 },
    { name: 'Mach 6 scramjet', mode: 'scramjet', M: 6, h: 28, H: .5, n: 3, total: 18 }];
  const round = a => a.map(x => Math.round(x * 10) / 10);
  const make = p => ({ mode: p.mode, M: p.M, h: p.h, H: p.H, f: 1, ramps: round(p.total ? P.equalStrengthRamps(p.M, p.n, p.total) : P.optimumRamps(p.M, p.n)) });
  let S = make(PRE[1]), kept = [], hist = [], D = null, now = null, err = '';
  try { const o = JSON.parse(localStorage[KEY]); if (o.S.ramps.length) { S = o.S; kept = o.kept; } } catch { /* first visit */ }

  const attempt = fn => { try { return fn(); } catch (e) { if (!(e instanceof P.Detached)) throw e; err = e.message; return null; } };
  const lowest = () => { let lo = 1.05; for (let M = S.M; M > 1.05; M -= .01) { try { P.offDesign(M, D, S.ramps, S.mode); } catch { lo = M + .01; break; } } return Math.min(lo, S.M); };
  let lo = 1;

  function solve() {
    err = ''; D = attempt(() => P.analyse(S.M, S.ramps, S.mode));
    if (D) { lo = lowest(); now = P.offDesign(lo + (S.M - lo) * S.f, D, S.ramps, S.mode); } else now = null;
  }

  // ---------- drawing ----------
  const cv = $('cv'), ctx = cv.getContext('2d'); let box = null, tick = 0;
  const grain = (() => { const c = document.createElement('canvas'); c.width = c.height = 160; const x = c.getContext('2d'), d = x.createImageData(160, 160); for (let i = 0; i < d.data.length; i += 4) { d.data[i] = d.data[i + 1] = d.data[i + 2] = Math.random() * 255; d.data[i + 3] = 13; } x.putImageData(d, 0, 0); return c; })();

  function shape() {
    const g = D.geometry, a = sum(S.ramps), t = g.throat, L = g.lip, F = g.shoulder;
    if (S.mode === 'scramjet') { const x = L[0] + Math.max(1.1, L[0] * .28); return { floor: [F, F, [x, F[1]], [x, F[1]]], ceil: [L, L, [x, 1], [x, 1]], top: [[L[0] + .5, 1.09], [x, 1.16]], x }; }
    const len = Math.max(1, t * 2.4), up = Math.tan(a * Math.PI / 180), k = len * .5, x = L[0] + len, y = F[1] + k * up * .75;
    return { floor: [F, [F[0] + k * .7, F[1] + k * .7 * up], [x - k, y], [x, y]], ceil: [L, [L[0] + k * .7, 1 + k * .7 * up], [x - k, y + t * 1.7], [x, y + t * 1.7]], top: [[L[0] + k * .7, 1.06 + k * up], [x, y + t * 1.7 + .14]], x };
  }
  function draw() {
    const W = cv.clientWidth, Hh = cv.clientHeight, dpr = Math.min(devicePixelRatio || 1, 2);
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(Hh * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(Hh * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const css = getComputedStyle(document.body), dark = css.colorScheme.includes('dark') && !css.colorScheme.includes('light') || matchMedia('(prefers-color-scheme:dark)').matches && document.documentElement.dataset.theme !== 'light';
    const lv = dark ? 118 : 184, grey = v => `rgb(${v},${v + 2},${v + 3})`, hot = dark ? '#ff5a6e' : '#c8102e';
    const bg = ctx.createRadialGradient(W * .45, Hh * .45, 0, W * .45, Hh * .45, W * .7); bg.addColorStop(0, grey(lv + 22)); bg.addColorStop(1, grey(lv - 26)); ctx.fillStyle = bg; ctx.fillRect(0, 0, W, Hh);
    if (!D || !now) { ctx.fillStyle = ctx.createPattern(grain, 'repeat'); ctx.fillRect(0, 0, W, Hh); box = null; return; }
    const g = D.geometry, B = shape(), x0 = -.22 * Math.max(1, g.lip[0] / 2), y1 = Math.max(1.28, B.top[1][1] + .1), y0 = -.24, sc = Math.min(W / (B.x - x0), Hh / (y1 - y0));
    const ox = (W - (B.x - x0) * sc) * .55 - x0 * sc, oy = (Hh + (y1 + y0) * sc) / 2, X = p => ox + p[0] * sc, Y = p => oy - p[1] * sc;
    const poly = (pts, f) => { ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(X(p), Y(p)) : ctx.moveTo(X(p), Y(p))); ctx.closePath(); ctx.fillStyle = f; ctx.fill(); };
    const n = S.ramps.length, st = now.stations, path = now.path, C = [...g.corners, g.shoulder];
    const shade = i => grey(Math.max(24, Math.round(lv + 6 - 17 * Math.log2(st[i].p))));
    for (let i = 1; i <= n; i++) poly([C[i - 1], C[i], path[n], ...(i < n ? [path[i]] : []), path[i - 1]], shade(i));
    // duct
    const bez = (q, back) => back ? ctx.bezierCurveTo(X(q[2]), Y(q[2]), X(q[1]), Y(q[1]), X(q[0]), Y(q[0])) : ctx.bezierCurveTo(X(q[1]), Y(q[1]), X(q[2]), Y(q[2]), X(q[3]), Y(q[3]));
    ctx.beginPath(); ctx.moveTo(X(B.floor[0]), Y(B.floor[0])); bez(B.floor); ctx.lineTo(W, Y(B.floor[3])); ctx.lineTo(W, Y(B.ceil[3])); ctx.lineTo(X(B.ceil[3]), Y(B.ceil[3])); bez(B.ceil, true); ctx.closePath(); ctx.fillStyle = shade(n + 1); ctx.fill();
    // cowl shock end point off design
    let foot = g.shoulder;
    if (S.mode === 'scramjet') { const d = (st[n].angle - st[n + 1].beta) * Math.PI / 180, L = g.lip, far = L[0] + (g.shoulder[1] - 1) / Math.tan(d); if (far >= g.shoulder[0]) foot = [Math.min(far, B.x), 1 + (Math.min(far, B.x) - L[0]) * Math.tan(d)]; else { const c = C[n - 1], m = Math.tan(st[n].angle * Math.PI / 180), xx = (1 - L[0] * Math.tan(d) - c[1] + c[0] * m) / (m - Math.tan(d)); foot = [xx, c[1] + (xx - c[0]) * m]; } if (foot[0] < g.shoulder[0]) poly([g.shoulder, foot, g.lip], shade(n + 1)); else poly([g.shoulder, foot, g.lip], shade(n)); }
    // tracers
    ctx.save(); ctx.lineWidth = 1.6; ctx.strokeStyle = hot; ctx.lineCap = 'round';
    const lines = Math.max(3, Math.min(7, Math.floor(sc / 34)));
    for (let k = 0; k < lines; k++) {
      const s = (k + .5) / lines, pts = [[-ox / sc, path[0][1] * s]];
      let p = pts[0], a = 0;
      for (let i = 0; i < n; i++) { const w = (st[i].angle + st[i + 1].beta) * Math.PI / 180, m = Math.tan(a), c = C[i], x = (p[1] - p[0] * m - c[1] + c[0] * Math.tan(w)) / (Math.tan(w) - m); p = [x, p[1] + (x - p[0]) * m]; pts.push(p); a = st[i + 1].angle * Math.PI / 180; }
      const m = Math.tan(a), sx = S.mode === 'ramjet' ? g.shoulder : foot, dx = g.lip[0] - sx[0], dy = g.lip[1] - sx[1], u = (p[1] + (sx[0] - p[0]) * m - sx[1]) / (dy - dx * m); p = [sx[0] + dx * u, sx[1] + dy * u]; pts.push(p);
      ctx.beginPath(); pts.forEach((q, i) => i ? ctx.lineTo(X(q), Y(q)) : ctx.moveTo(X(q), Y(q)));
      if (S.mode === 'ramjet') { const mix = i => [B.floor[i][0] + (B.ceil[i][0] - B.floor[i][0]) * u, B.floor[i][1] + (B.ceil[i][1] - B.floor[i][1]) * u]; const q = [0, 1, 2, 3].map(mix); bez(q); ctx.lineTo(W, Y(q[3])); } else ctx.lineTo(W, Y(p));
      ctx.setLineDash([16, 30]); ctx.lineDashOffset = -tick - k * 13; ctx.stroke();
    }
    ctx.restore();
    // shocks: dark line with a bright edge, as a knife edge renders them
    const shock = (a, b, fade) => { const d = Math.hypot(X(b) - X(a), Y(b) - Y(a)) || 1, nx = -(Y(b) - Y(a)) / d, ny = (X(b) - X(a)) / d; const e = fade ? [b[0] + (b[0] - a[0]) * .1, b[1] + (b[1] - a[1]) * .1] : b;
      for (const [w, o, col] of [[7, 0, 'rgba(0,0,0,.12)'], [2.4, 0, '#0b0c0d'], [1.4, 2.1, 'rgba(255,255,255,.8)']]) { ctx.beginPath(); ctx.moveTo(X(a) + nx * o, Y(a) + ny * o); ctx.lineTo(X(e) + nx * o, Y(e) + ny * o); ctx.lineWidth = w; ctx.strokeStyle = col; ctx.stroke(); } };
    for (let i = 1; i <= n; i++) shock(C[i - 1], path[i - 1], path[0][1] < .999);
    shock(foot, g.lip);
    // metal, black as in a real schlieren image
    ctx.fillStyle = '#08090a'; ctx.beginPath(); C.forEach((p, i) => i ? ctx.lineTo(X(p), Y(p)) : ctx.moveTo(X(p), Y(p))); bez(B.floor); ctx.lineTo(W, Y(B.floor[3])); ctx.lineTo(W, Hh); ctx.lineTo(X([Math.max(.5, g.lip[0] * .55), 0]), Hh); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(X(B.ceil[0]), Y(B.ceil[0])); bez(B.ceil); ctx.lineTo(W, Y(B.ceil[3])); ctx.lineTo(W, Y(B.top[1])); ctx.lineTo(X(B.top[1]), Y(B.top[1])); ctx.quadraticCurveTo(X(B.top[0]), Y(B.top[0]), X(g.lip), Y(g.lip)); ctx.closePath(); ctx.fill();
    ctx.fillStyle = ctx.createPattern(grain, 'repeat'); ctx.fillRect(0, 0, W, Hh);
    // labels
    ctx.font = '600 15px Archivo, Arial, sans-serif'; ctx.textBaseline = 'middle';
    const tag = (t, x, y, al, col = '#0b0c0d') => { ctx.textAlign = al; ctx.fillStyle = col; ctx.fillText(t, x, y); };
    tag('Mach ' + now.M.toFixed(2), 16, 24, 'left');
    const e = st[n + 1], ym = (Y(B.floor[3]) + Y(B.ceil[3])) / 2;
    if (Y(B.floor[3]) - Y(B.ceil[3]) > 24) tag('Mach ' + e.M.toFixed(2), W - 16, ym, 'right', '#fff');
    let prev = -99;
    for (let i = 1; i <= n; i++) { const mx = X([(C[i - 1][0] + C[i][0]) / 2, 0]), my = Y([0, (C[i - 1][1] + C[i][1]) / 2]) + 22; const f = st[i].M.toFixed(2); if (mx - prev > 46 && X(C[i]) - X(C[i - 1]) > 40 && mx > X([Math.max(.5, g.lip[0] * .55) * .75, 0])) { tag(f, mx, my, 'center', '#fff'); prev = mx; } }
    box = 1;
  }

  // ---------- panels ----------
  function slider(i, v) { return `<div class="s"><label for="r${i}">Ramp ${i + 1} turns the flow</label><span class="u"><input type="number" id="r${i}n" data-r="${i}" aria-label="Ramp ${i + 1} angle in degrees" min="0.5" max="35" step="0.1" value="${v}">°</span><input type="range" id="r${i}" data-r="${i}" min="0.5" max="35" step="0.1" value="${v}"></div>`; }
  // Fill a number box, but never while someone is typing in it
  const show = (id, v) => { if (document.activeElement !== $(id)) $(id).value = v; };
  function render(keepSliders) {
    solve();
    $('mf').value = S.f; $('mf').disabled = $('mfn').disabled = !D; $('mfn').min = lo.toFixed(2); $('mfn').max = S.M; show('mfn', now ? +now.M.toFixed(2) : '');
    $('warn').textContent = D ? '' : (err.includes('at most') ? 'So long, attached shock. ' : '') + err + '.';
    for (const b of $('mode').children) b.setAttribute('aria-pressed', b.dataset.mode === S.mode);
    for (const k of ['M', 'h', 'H']) { $(k).value = S[k]; show(k + 'n', S[k]); }
    const at = P.atmosphere(S.h * 1000), V = S.M * at.a, q = .5 * at.rho * V * V;
    $('air').textContent = `Outside: ${(at.p / 1000).toFixed(2)} kPa, ${at.T.toFixed(0)} K. Speed ${Math.round(V)} m/s, dynamic pressure ${(q / 1000).toFixed(0)} kPa.`;
    $('best').textContent = S.mode === 'ramjet' ? 'Find best angles' : 'Even out the shocks'; $('best').disabled = false;
    $('add').disabled = S.ramps.length > 4; $('del').disabled = S.ramps.length < 2; $('undo').disabled = !hist.length; $('keep').disabled = !D || kept.length > 9;
    if (keepSliders) S.ramps.forEach((v, i) => { $('r' + i).value = v; show(`r${i}n`, v); }); else $('ramps').innerHTML = S.ramps.map((v, i) => slider(i, v)).join('');
    const dash = '–', o = D || {}, r = now?.recovery, mil = now && P.mil(now.M), Tt = at.T * (now?.stations.at(-1).T || 0), mdot = now && at.rho * now.M * at.a * S.H * now.capture;
    const cells = [
      ['Pressure recovery', r != null ? pc(r) : dash, r != null ? `${r >= mil ? 'Above' : 'Below'} the MIL-E-5008B reference of ${pc(mil)}, before viscous losses` : 'No attached solution'],
      ['Kinetic energy efficiency', r != null ? pc(P.keEfficiency(now.M, r)) : dash, 'Energy left after the shocks'],
      ['Static pressure rise', now ? now.stations.at(-1).p.toFixed(1) + '×' : dash, now ? `${Math.round(Tt)} K at the exit${Tt > 800 ? ', where real air departs from this model' : ''}` : ''],
      ['Air captured', mdot ? mdot.toFixed(1) + ' kg/s' : dash, now ? (now.capture > .9995 ? 'Per metre of width, nothing spilled' : `Per metre of width, ${pc(1 - now.capture)} spilled`) : ''],
      S.mode === 'ramjet' ? ['Contraction', D ? o.contraction.toFixed(2) : dash, 'Capture area over throat area'] : ['Internal contraction', D ? o.internal.toFixed(2) : dash, D ? (o.internal <= o.kantrowitz ? `Starts by itself (limit ${o.kantrowitz.toFixed(2)})` : `Needs help to start (limit ${o.kantrowitz.toFixed(2)})`) : '']];
    $('out').innerHTML = cells.map(c => `<div><dt>${c[0]}</dt><dd class="n">${c[1]}</dd><dd>${c[2]}</dd></div>`).join('');
    $('st').innerHTML = now ? now.stations.map(s => `<tr><td>${s.name}</td><td>${s.M.toFixed(2)}</td><td>${s.p.toFixed(2)}</td><td>${Math.round(s.T * at.T)} K</td><td>${pc(s.pt)}</td></tr>`).join('') : '<tr><td colspan="5">Reduce the ramp angles or raise the Mach number.</td></tr>';
    plot(); compare(); draw();
    try { localStorage[KEY] = JSON.stringify({ S, kept }); } catch { /* storage is optional */ }
  }
  function plot() {
    const el = $('plot'), W = el.clientWidth || 400, H = 300, l = 44, b = 34, top0 = 10; if (!D) { el.innerHTML = ''; $('pn').textContent = ''; return; }
    const a = Math.min(lo, S.M - .02), z = S.M, xs = Array.from({ length: 41 }, (_, i) => a + (z - a) * i / 40), pts = xs.map(M => { try { return P.offDesign(M, D, S.ramps, S.mode); } catch { return null; } }).filter(Boolean);
    const lowv = Math.min(...pts.map(p => Math.min(p.recovery, p.capture, P.mil(p.M)))), y0 = Math.max(0, Math.floor(lowv * 10 - .5) / 10), X = M => l + (M - a) / (z - a) * (W - l - 8), Y = v => H - b - (v - y0) / (1 - y0) * (H - b - top0);
    const line = f => pts.map((p, i) => (i ? 'L' : 'M') + X(p.M).toFixed(1) + ' ' + Y(f(p)).toFixed(1)).join(''), step = (1 - y0) > .5 ? .2 : .1, gy = []; for (let v = 1; v >= y0 - 1e-9; v -= step) gy.push(v);
    const placed = [];
    const fr = p => p.recovery, fc = p => p.capture, fm = p => P.mil(p.M);
    // Put each label where it sits furthest from every curve and from the other labels
    const put = (f, t, c) => { let top = null; const w = t.length * 7.6;
      for (const i of [.02, .15, .3, .45, .6, .72].map(k => Math.floor(pts.length * k))) for (const dy of [-10, 21]) { const x = X(pts[i].M), y = Y(f(pts[i])) + dy; if (x + w > W - 8 || y > H - b - 4 || y < top0) continue;
        const gap = Math.min(40, ...pts.filter(p => X(p.M) >= x - 4 && X(p.M) <= x + w).flatMap(p => [fr, fc, fm].map(g => Math.abs(Y(g(p)) - (y - 5)))), ...placed.map(q => Math.abs(q.x - x) < 130 ? Math.abs(q.y - y) : 99)); if (!top || gap > top.gap) top = { x, y, gap }; }
      if (!top || top.gap < 7) return ''; placed.push(top); return `<text x="${top.x}" y="${top.y}" style="fill:${c};font-weight:600">${t}</text>`; };
    el.innerHTML = gy.map(v => `<line x1="${l}" x2="${W - 8}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--rule)"/><text x="${l - 8}" y="${Y(v) + 5}" text-anchor="end">${Math.round(v * 100)}%</text>`).join('')
      + `<path d="${line(fm)}" fill="none" stroke="var(--soft)" stroke-width="2" stroke-dasharray="3 5"/><path d="${line(fc)}" fill="none" stroke="var(--hot)" stroke-width="3"/><path d="${line(fr)}" fill="none" stroke="var(--ink)" stroke-width="3"/>`
      + (z - a > .08 ? put(fr, 'Recovery', 'var(--ink)') + put(fc, 'Air captured', 'var(--hot)') + put(fm, 'MIL-E-5008B', 'var(--soft)') : '')
      + `<circle cx="${X(now.M)}" cy="${Y(now.recovery)}" r="6" fill="var(--ink)"/><circle cx="${X(now.M)}" cy="${Y(now.capture)}" r="6" fill="var(--hot)"/><text x="${l}" y="${H - 8}">Mach ${a.toFixed(2)}</text><text x="${W - 8}" y="${H - 8}" text-anchor="end">Mach ${z.toFixed(2)} design</text>`;
    $('pn').textContent = lo > 1.06 ? `This shape works down to about Mach ${lo.toFixed(2)}. Below that a shock detaches or the shocks merge early, so a real aircraft would move the ramps.` : 'This shape keeps attached shocks across the whole range shown.';
  }
  function compare() {
    $('cmp').innerHTML = kept.map((k, i) => `<div class="cmp"><span><button class="open" data-o="${i}">${esc(k.name)}</button><small>${k.mode === 'ramjet' ? 'Ramjet' : 'Scramjet'}, ramps ${k.ramps.map(x => x.toFixed(1)).join(', ')}°</small></span><div><i style="width:${k.recovery * 100}%"></i></div><b>${pc(k.recovery)}</b><button data-x="${i}" aria-label="Remove ${esc(k.name)}">✕</button></div>`).join('') || '<p class="soft">No designs added yet. Bars will show pressure recovery.</p>';
    $('copy').disabled = !kept.length; $('to3d').disabled = !D;
  }
  function check() {
    const M = +$('c-m').value, p = +$('c-p').value, t = +$('c-t').value, ok = M > 1 && p > 0 && p <= 1 && t > 1;
    $('co').innerHTML = ok ? [['Kinetic energy efficiency', pc(P.keEfficiency(M, p), 2)], ['Compression efficiency', pc(P.compressionEfficiency(M, p, t), 2)], ['Recovery against MIL-E-5008B', (p / P.mil(M)).toFixed(2) + '×']].map(r => `<tr><td>${r[0]}</td><td><b>${r[1]}</b></td></tr>`).join('') + (t > P.ttT(M) ? '<tr><td colspan="2">That temperature is above the stagnation temperature, so one of these inputs is off.</td></tr>' : '') : '<tr><td>Mach and temperature ratio must be above 1, and total pressure ratio between 0 and 1.</td></tr>';
  }

  // ---------- events ----------
  let base = JSON.stringify(S);
  const commit = () => { const s = JSON.stringify(S); if (s !== base) { hist.push(base); if (hist.length > 50) hist.shift(); base = s; $('undo').disabled = false; } };
  const set = fn => { fn(); commit(); render(); };
  for (const k of ['M', 'h', 'H']) $(k).addEventListener('input', e => { S[k] = +e.target.value; render(true); });
  $('ramps').addEventListener('input', e => { if (e.target.type !== 'range') return; S.ramps[+e.target.dataset.r] = +e.target.value; render(true); });
  $('mf').addEventListener('input', e => { S.f = +e.target.value; render(true); });
  // Typed values: apply while they are in range, and pull them into range on Enter or when leaving the box
  const typed = (t, final) => {
    if (t.type !== 'number' || t.id.startsWith('c-')) return;
    let v = parseFloat(t.value);
    if (!Number.isFinite(v) || !final && (v < +t.min || v > +t.max)) { if (final) { t.blur(); render(true); } return; }
    v = Math.min(+t.max, Math.max(+t.min, v));
    if (t.dataset.r) S.ramps[+t.dataset.r] = v; else if (t.id === 'mfn') S.f = S.M > lo ? Math.min(1, Math.max(0, (v - lo) / (S.M - lo))) : 1; else S[t.id.slice(0, -1)] = v;
    if (final) { commit(); t.value = v; }
    render(true);
  };
  document.addEventListener('input', e => typed(e.target, false));
  document.addEventListener('change', e => typed(e.target, true));
  document.addEventListener('change', e => { if (e.target.type === 'range') commit(); });
  $('mode').addEventListener('click', e => { const m = e.target.dataset.mode; if (m && m !== S.mode) set(() => { S.mode = m; S.f = 1; const n = S.ramps.length; if (m === 'ramjet') S.ramps = round(P.optimumRamps(S.M, n)); else { const t = [18, 15, 12, 9, 6].map(x => P.equalStrengthRamps(S.M, n, x)).find(x => { try { P.analyse(S.M, x, m); return true; } catch { return false; } }); if (t) S.ramps = round(t); } }); });
  $('best').addEventListener('click', () => set(() => { const t = S.mode === 'ramjet' ? P.optimumRamps(S.M, S.ramps.length) : P.equalStrengthRamps(S.M, S.ramps.length, sum(S.ramps)); if (t) S.ramps = round(t); }));
  $('add').addEventListener('click', () => set(() => S.ramps.push(4))); $('del').addEventListener('click', () => set(() => S.ramps.pop()));
  $('undo').addEventListener('click', () => { if (hist.length) { base = hist.pop(); S = JSON.parse(base); render(); } });
  $('pre').innerHTML = PRE.map((p, i) => `<button data-p="${i}" id="p${i}">${p.name}</button>`).join('');
  $('pre').addEventListener('click', e => { const p = PRE[e.target.dataset.p]; if (p) set(() => S = make(p)); });
  $('keep').addEventListener('click', () => { kept.push({ name: `Mach ${S.M.toFixed(2)}, ${S.ramps.length} ramp${S.ramps.length > 1 ? 's' : ''}`, mode: S.mode, M: S.M, h: S.h, H: S.H, ramps: [...S.ramps], recovery: D.recovery, ke: D.ke, comp: D.comp, p: D.p }); render(true); });
  $('cmp').addEventListener('click', e => { const i = e.target.dataset.x; const k = kept[e.target.dataset.o]; if (i != null) { kept.splice(+i, 1); render(true); } else if (k) set(() => S = { mode: k.mode, M: k.M, h: k.h, H: k.H ?? S.H, f: 1, ramps: [...k.ramps] }); });
  $('copy').addEventListener('click', async () => { const csv = 'name,mode,mach,altitude_km,ramps_deg,recovery,ke_efficiency,compression_efficiency,pressure_ratio\n' + kept.map(k => [k.name.replace(',', ''), k.mode, k.M, k.h, k.ramps.join(' '), k.recovery.toFixed(5), k.ke.toFixed(5), k.comp.toFixed(5), k.p.toFixed(3)].join()).join('\n'); try { await navigator.clipboard.writeText(csv); $('copy').textContent = 'Copied'; } catch { $('copy').textContent = 'Copy was blocked'; } setTimeout(() => $('copy').textContent = 'Copy as CSV', 1600); });
  $('to3d').addEventListener('click', () => { // the sizing page works from airflow, so hand it the air this inlet captures
    const at = P.atmosphere(S.h * 1000), aspect = 1.2; try { localStorage['mostlysubsonic-size'] = JSON.stringify({ type: 'ramp', M: S.M, h: S.h, mdot: +(at.rho * S.M * at.a * S.H * S.H * aspect).toFixed(3), aspect, need: Math.round(P.mil(S.M) * 100), n: S.ramps.length, mode: S.mode, custom: S.ramps }); location.href = 'index.html'; } catch { $('to3d').textContent = 'This browser is blocking storage'; }
  });
  for (const k of ['c-m', 'c-p', 'c-t']) $(k).addEventListener('input', check);

  $('req').innerHTML = RECORD.map(r => `<li><span class="tag${r.passed ? '' : ' no'}">${r.passed ? 'Verified' : 'Failed'}</span><b>${r.id}</b> ${esc(r.text)}<span>${r.evidence.map(esc).join('. ')}.</span></li>`).join('');
  check(); render();
  const ro = new ResizeObserver(() => { draw(); plot(); }); ro.observe($('view'));
  document.fonts?.ready.then(draw);
  const mo = new MutationObserver(draw); mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  matchMedia('(prefers-color-scheme:dark)').addEventListener('change', draw);
  if (!matchMedia('(prefers-reduced-motion:reduce)').matches) { let seen = true; const io = new IntersectionObserver(e => seen = e[0].isIntersecting); io.observe(cv); let t0 = 0; const loop = t => { if (seen && t - t0 > 32) { tick += 2.2; t0 = t; if (box) draw(); } requestAnimationFrame(loop); }; requestAnimationFrame(loop); }
}
