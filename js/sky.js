/* The sky behind the inlet. Its colour follows the altitude and its clouds follow the speed. */
function Sky(el) {
  // altitude in km, colour overhead, colour at the horizon
  const STOPS = [[0, [27, 116, 190], [190, 226, 246]], [11, [22, 84, 160], [139, 190, 231]], [20, [17, 54, 122], [92, 150, 208]], [40, [10, 27, 66], [58, 108, 172]]];
  const rnd = (s => () => (s = s * 16807 % 2147483647) / 2147483647)(42), cloud = (x, y, k) => [[0, 0, 150], [34, -13, 88], [-26, 13, 112]].map(([a, b, w]) => `<rect x="${x + a * k}" y="${y + b * k}" width="${w * k}" height="${14 * k}" rx="${7 * k}"/>`).join('');
  const tile = (n, a, b) => `<svg viewBox="0 0 1600 800" preserveAspectRatio="xMidYMid slice" fill="#fff">${Array.from({ length: n }, (_, i) => cloud(60 + (i + rnd() * .6) * 1400 / n, 180 + rnd() * 560, a + rnd() * (b - a))).join('')}</svg>`;
  const layer = (n, a, b, o) => { const d = document.createElement('div'), t = tile(n, a, b); d.className = 'cloud'; d.style.opacity = o; d.innerHTML = t + t; return d; };
  const far = layer(5, .5, .9, .28), near = layer(3, 1.2, 1.9, .34), stars = document.createElement('div'); stars.className = 'stars';
  stars.innerHTML = `<svg viewBox="0 0 1600 500" preserveAspectRatio="xMidYMin slice" fill="#fff">${Array.from({ length: 90 }, () => `<circle cx="${(rnd() * 1600).toFixed(0)}" cy="${(rnd() * rnd() * 480).toFixed(0)}" r="${(.6 + rnd()).toFixed(1)}"/>`).join('')}</svg>`;
  const clouds = document.createElement('div'); clouds.className = 'clouds'; clouds.append(far, near); el.append(stars, clouds);
  const move = [[far, 150], [near, 80]].map(([d, s]) => { const a = d.animate([{ transform: 'translateX(-50%)' }, { transform: 'none' }], { duration: s * 1000, iterations: Infinity }); if (matchMedia('(prefers-reduced-motion:reduce)').matches) a.pause(); return a; });
  return (h, M) => {
    const i = Math.max(1, STOPS.findIndex(s => s[0] >= h)), [a, b] = [STOPS[i - 1], STOPS[i]], u = (h - a[0]) / (b[0] - a[0]), mix = k => a[k].map((v, j) => Math.round(v + (b[k][j] - v) * u)), css = c => `rgb(${c})`, two = [mix(1), mix(2)];
    el.style.background = `linear-gradient(${two.map(css)})`; clouds.style.opacity = Math.max(0, Math.min(1, (14 - h) / 6)); stars.style.opacity = Math.max(0, Math.min(.9, (h - 18) / 14)); move.forEach(m => { m.playbackRate = .25 + M * 1.6; }); return two;
  };
}
