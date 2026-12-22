/* Lip and side-view coordinates, and the files made from them. Millimetres, x along the flow.
   Ducts are measured from the centre of the throat, spikes and ramps from their tip. */
const Profile = (() => {
  const S = typeof Solid !== 'undefined' ? Solid : require('./solid.js'), { cos, sin, tan, PI } = Math;
  /* Both sides of the lip, each starting at the foremost point. n points a side, closer together where it curves most. */
  function lip(q, r, k, n = 60) {
    if (q.type === 's' || q.type === 'straight') {
      const g = S.lipShape(r.D, q.wall, q), at = i => PI / 2 * i / n, line = f => Array.from({ length: n + 1 }, (_, i) => f(at(i)));
      return { ...g, inside: line(f => [-g.a * cos(f), g.rt + g.b * (1 - sin(f))]), outside: line(f => [-g.a + g.e * (1 - cos(f)), g.rc + g.d * sin(f)]), nose: { in: g.inside, out: g.outside } };
    }
    if (q.type === 'cone') { const { roof, skin } = k.k, m = Math.min(roof.length, 14); return { inside: roof.slice(0, m).map(p => [p.x, p.r]), outside: skin.slice(0, m).map(p => [p.x, p.r]) }; }
    const c = k.o.cowl; return { inside: [c[0], c[1]], outside: [...c.slice(2)].reverse() };
  }
  /* The side view at the middle of the inlet, as named outlines. */
  function section(q, k) {
    if (k.rings) {
      const edge = (g, s) => [g.x - s * g.r * sin(g.a), g.y + s * g.r * cos(g.a)], { inner, outer } = k.rings;
      return [['Upper wall', 1], ['Lower wall', -1]].map(([name, s]) => [name, [...outer.map(g => edge(g, s)), ...[...inner].reverse().map(g => edge(g, s))].slice(0, -1)]).concat([['Centreline', inner.map(g => [g.x, g.y]), true]]);
    }
    if (k.k) { const { cone, body, roof, skin } = k.k, up = s => [['Cowl ' + (s > 0 ? 'upper' : 'lower'), [...skin.map(p => [p.x, s * p.r]), ...[...roof].reverse().map(p => [p.x, s * p.r])]]]; const top = [...cone, ...body].map(p => [p.x, p.r]); return [['Spike', [...top, ...[...top].reverse().map(p => [p[0], -p[1]])]], ...up(1), ...up(-1)]; }
    return [['Ramp', k.o.ramp], ['Cowl', k.o.cowl], ['Side plate', k.o.side]];
  }
  const f4 = v => (Math.abs(v) < 5e-5 ? 0 : v).toFixed(4), rows = l => l.map(r => r.join(',')).join('\r\n') + '\r\n';
  const lipCSV = (p, flat) => { const x0 = p.inside[0][0]; return rows([['side', 'x_mm', flat ? 'y_mm' : 'radius_mm', 'x_from_lip_mm'], ...['inside', 'outside'].flatMap(s => p[s].map(([x, r]) => [s, f4(x), f4(r), f4(x - x0)]))]); };
  const sectionCSV = l => rows([['outline', 'point', 'x_mm', 'y_mm'], ...l.flatMap(([n, pts]) => pts.map((p, i) => [n, i + 1, f4(p[0]), f4(p[1])]))]);
  /* One curve, from the inside end round the lip to the outside end. SolidWorks and Fusion read it as a list of x y z points. */
  const lipCurve = p => { const q = [...[...p.inside].reverse(), ...p.outside]; return q.filter((a, i) => !i || Math.hypot(a[0] - q[i - 1][0], a[1] - q[i - 1][1]) > 1e-6); };
  const xyz = pts => pts.map(p => [f4(p[0]), f4(p[1]), '0.0000'].join('\t')).join('\r\n') + '\r\n';
  /* DXF release 12, the version every CAD program opens. outlines: [layer, points, open] */
  function dxf(outlines) {
    const o = ['0', 'SECTION', '2', 'HEADER', '9', '$ACADVER', '1', 'AC1009', '9', '$INSUNITS', '70', '4', '0', 'ENDSEC', '0', 'SECTION', '2', 'TABLES', '0', 'TABLE', '2', 'LAYER', '70', String(outlines.length)], layer = n => n.toUpperCase().replace(/ /g, '_');
    outlines.forEach(([n]) => o.push('0', 'LAYER', '2', layer(n), '70', '0', '62', '7', '6', 'CONTINUOUS')); o.push('0', 'ENDTAB', '0', 'ENDSEC', '0', 'SECTION', '2', 'ENTITIES');
    outlines.forEach(([n, pts, open]) => { o.push('0', 'POLYLINE', '8', layer(n), '66', '1', '10', '0.0', '20', '0.0', '30', '0.0', '70', open ? '0' : '1'); pts.forEach(p => o.push('0', 'VERTEX', '8', layer(n), '10', f4(p[0]), '20', f4(p[1]), '30', '0.0')); o.push('0', 'SEQEND', '8', layer(n)); });
    return [...o, '0', 'ENDSEC', '0', 'EOF', ''].join('\r\n');
  }
  return { lip, section, lipCSV, sectionCSV, lipCurve, xyz, dxf };
})();
if (typeof module !== 'undefined') module.exports = Profile;
