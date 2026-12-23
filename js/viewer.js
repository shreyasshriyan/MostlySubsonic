/* A small WebGL viewer: drag to turn, pinch or use the buttons to zoom, cut the model open, and watch the air move. */
function Viewer(canvas) {
  const gl = canvas.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: true }); if (!gl) return null;
  const VS = 'attribute vec3 p,n;attribute float v;attribute vec2 t;uniform mat4 m;uniform float size;varying vec3 w,N;varying float V;varying vec2 T;void main(){w=p;N=n;V=v;T=t;gl_Position=m*vec4(p,1.);gl_PointSize=size;}';
  // v is 0 to 1 along the Mach scale. Below -1.5 a cut face, below -2.5 a shock, below -3.5 an air dot
  // Between -1.5 and 0 is the hardware: -1.2 carbon fibre, -1 brushed titanium, -.8 the polished lip, -.6 frames and flange, -.4 bolts, -.2 the engine
  // t runs along and around the surface, counted in carbon tows (the flat bundles of fibre)
  // Colours are multiplied by their opacity, so smoothed edges fade into the sky and not into black
  // Metal is lit by the sky it flies in: top and low are the sky's colours overhead and at the horizon
  const FS = `precision highp float;varying vec3 w,N;varying float V;varying vec2 T;uniform float cut,eps,px,tow;uniform vec3 eye,top,low,sun;
vec3 scale(float t){vec3 a=vec3(.76,.95,1.),b=vec3(.20,.62,.95),c=vec3(.03,.13,.40);return t<.5?mix(a,b,t*2.):mix(b,c,t*2.-1.);}
void main(){if(cut>.5&&w.z>eps)discard;
if(V<-3.5){vec2 q=gl_PointCoord-.5;float d=length(q);if(d>.5)discard;float o=smoothstep(.5,.42,d)*(d>.32?.55:1.);gl_FragColor=vec4(mix(vec3(1.),vec3(.05,.15,.34),smoothstep(.28,.36,d))*o,o);return;}
if(V<-2.5){gl_FragColor=vec4(.26);return;}
if(V<-1.5){float s=mod(gl_FragCoord.x+gl_FragCoord.y,8.*px);gl_FragColor=vec4(mix(vec3(1.,.93,.89),vec3(1.,.42,.18),smoothstep(5.*px,5.8*px,s)*smoothstep(8.*px,7.4*px,s)),1.);return;}
vec3 e=normalize(eye-w),k=normalize(N);if(dot(k,e)<0.)k=-k;vec3 l=sun,r=reflect(-e,k);float d=max(dot(k,l),0.),h=.5+.5*k.y,f=pow(1.-max(dot(k,e),0.),3.),s=pow(max(dot(r,l),0.),40.);
vec3 above=mix(top,vec3(1.),.62),below=mix(low,top,.55),fill=mix(below,above,smoothstep(.05,.95,h)),glow=mix(below,mix(low,vec3(1.),.5),smoothstep(-.35,.5,r.y));
vec3 c;if(V<-1.1){ // 2 by 2 twill under clear lacquer. Fibres shine across their own direction, so the two directions catch the light in turn
vec3 a=normalize(vec3(1.,0.,0.)-k*k.x+vec3(0.,1e-4,0.)),b=cross(k,a),q=normalize(l+e);vec2 i=floor(T),u=fract(T)-.5;float over=step(2.,mod(i.x+i.y,4.)),see=smoothstep(2.,5.,tow*max(dot(k,e),.25));
float bend=(over>.5?u.y:u.x)*.55,A=dot(a,q),B=dot(b,q);float s1=pow(max(1.-pow(A,2.),0.),26.),s2=pow(max(1.-pow(B,2.),0.),26.),edge=1.-.55*smoothstep(.34,.5,abs(over>.5?u.y:u.x));
float lit=mix((s1+s2)*.5,mix(s2,s1,over)*(1.+bend)*edge,see),tone=mix(.5,mix(.16,.95,over)*edge,see);
c=vec3(.050,.056,.068)*(.5+tone)+vec3(.42,.46,.52)*lit*(.25+.75*d)+fill*vec3(.17,.18,.20)*tone;c=mix(c,glow,.045+.42*f)+.55*pow(max(dot(r,l),0.),90.);}
else if(V<0.){vec3 m=V<-.9?vec3(.50,.51,.53)*(.94+.12*fract(sin(floor(T.x*7.)*12.9898)*43758.5)):V<-.7?vec3(.47,.49,.52):V<-.5?vec3(.24,.27,.32):V<-.3?vec3(.80,.83,.88):vec3(.17,.21,.28);float g=V<-.9?.16:V<-.7?.30:V<-.5?.10:.20;c=m*(fill*.70+vec3(1.,.985,.96)*.62*d);c=mix(c,glow,g*.8+.40*f)+(.14+g)*s;}
else{c=scale(clamp(V,0.,1.))*mix(vec3(.60,.72,.90),vec3(1.05),clamp(.18+.32*h+.62*d,0.,1.));c=mix(c,glow,.30*f)+.10*s;}gl_FragColor=vec4(min(c,1.),1.);}`;
  const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
  const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr); gl.useProgram(pr);
  const A = ['p', 'n', 'v', 't'].map(k => gl.getAttribLocation(pr, k)), U = Object.fromEntries(['m', 'size', 'cut', 'eps', 'eye', 'px', 'tow', 'top', 'low', 'sun'].map(k => [k, gl.getUniformLocation(pr, k)]));
  gl.enable(gl.DEPTH_TEST); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  // The whole inlet is seen from further forward, to look into its mouth
  const VIEWS = { whole: { yaw: -.78, pitch: .24, zoom: 1 }, cut: { yaw: -.42, pitch: .28, zoom: 1 }, air: { yaw: -.42, pitch: .28, zoom: 1 } }; let mode = 'whole', cam = { ...VIEWS[mode], yaw: VIEWS[mode].yaw - .7 }, goal = { ...VIEWS[mode] }, model = null, fit = [], light = [[.09, .33, .63], [.55, .75, .91]], clock = 0, last = 0, dirty = true; const dots = gl.createBuffer(); let dotData = new Float32Array(0);

  const upload = data => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); return { b, n: data.length / 9 }; };
  /* parts: [{ data, show: [modes], glass }], lanes: [{ p: [[x,y,z]], t: [seconds] }], box: [min, max] */
  function set(next) {
    if (model) model.parts.forEach(q => gl.deleteBuffer(q.b));
    fit = [[next.box[0][0], (next.box[0][1] + next.box[1][1]) / 2, 0]]; for (const { data } of next.parts) for (let i = 0, step = 9 * Math.max(1, Math.floor(data.length / 9 / 400)); i < data.length; i += step) fit.push([data[i], data[i + 1], data[i + 2]]);
    model = { ...next, parts: next.parts.map(q => ({ ...q, ...upload(q.data) })) }; dirty = true; }
  const sub = (a, b) => a.map((x, i) => x - b[i]), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0), unit = a => { const l = Math.hypot(...a) || 1; return a.map(x => x / l); };
  function draw() { // always at double size, which smooths the cut edge on ordinary screens too
    const dpr = 2, W = Math.round(canvas.clientWidth * dpr), H = Math.round(canvas.clientHeight * dpr); if (!W || !H || !model) return;
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const [lo, hi] = model.box, c = lo.map((x, i) => (x + hi[i]) / 2), R = Math.hypot(...sub(hi, lo)) / 2, f = 1 / Math.tan(.26), asp = W / H;
    const back = [Math.sin(cam.yaw) * Math.cos(cam.pitch), Math.sin(cam.pitch), Math.cos(cam.yaw) * Math.cos(cam.pitch)], x = unit(cross([0, 1, 0], back)), y = cross(back, x);
    // Closest distance at which the whole shape is in view, from whichever side
    let D = 0; for (const p of fit) { const q = sub(p, c), z = dot(q, back); D = Math.max(D, z + Math.abs(dot(q, x)) * f / asp * 1.06, z + Math.abs(dot(q, y)) * f * 1.1); }
    D /= cam.zoom; const eye = c.map((v, i) => v + back[i] * D), near = Math.max(D - R * 1.6, D * .02), far = D + R * 1.6, a = (far + near) / (near - far), b = 2 * far * near / (near - far), tr = [-dot(x, eye), -dot(y, eye), -dot(back, eye)];
    const col = i => [x[i] * f / asp, y[i] * f, a * back[i], -back[i]]; gl.uniformMatrix4fv(U.m, false, [...col(0), ...col(1), ...col(2), tr[0] * f / asp, tr[1] * f, a * tr[2] + b, -tr[2]]);
    gl.uniform3fv(U.eye, eye); gl.uniform1f(U.cut, mode === 'cut' ? 1 : 0); gl.uniform1f(U.eps, R * 1e-4); gl.uniform1f(U.size, 5 * dpr); gl.uniform1f(U.px, dpr); gl.uniform1f(U.tow, (model.tow || 1) * f * H / 2 / D / dpr); gl.uniform3fv(U.top, light[0]); gl.uniform3fv(U.low, light[1]); gl.uniform3fv(U.sun, unit(x.map((v, i) => back[i] * .7 + y[i] * .72 - v * .3))); // the sun stays over your left shoulder
   
    const bind = buf => { gl.bindBuffer(gl.ARRAY_BUFFER, buf); [[3, 0], [3, 12], [1, 24], [2, 28]].forEach(([n, o], i) => { gl.enableVertexAttribArray(A[i]); gl.vertexAttribPointer(A[i], n, gl.FLOAT, false, 36, o); }); };
    gl.disable(gl.BLEND); gl.depthMask(true); for (const q of model.parts) if (!q.glass && q.show.includes(mode)) { bind(q.b); gl.drawArrays(gl.TRIANGLES, 0, q.n); }
    gl.enable(gl.BLEND);
    if (model.lanes.length) {
      const k = 3; if (dotData.length !== model.lanes.length * k * 9) dotData = new Float32Array(model.lanes.length * k * 9).fill(-4);
      model.lanes.forEach((l, i) => { const T = l.t.at(-1); for (let j = 0; j < k; j++) { const s = (clock + T * (j / k + (i * .618) % 1)) % T; let q = 1; while (l.t[q] < s) q++; const u = (s - l.t[q - 1]) / (l.t[q] - l.t[q - 1] || 1), P = l.p[q - 1], Q = l.p[q]; dotData.set([P[0] + (Q[0] - P[0]) * u, P[1] + (Q[1] - P[1]) * u, (P[2] + (Q[2] - P[2]) * u) * (mode === 'whole' && i % 4 > 1 ? -1 : 1)], (i * k + j) * 9); } });
      bind(dots); gl.bufferData(gl.ARRAY_BUFFER, dotData, gl.DYNAMIC_DRAW); gl.drawArrays(gl.POINTS, 0, dotData.length / 9);
    }
    gl.depthMask(false); for (const q of model.parts) if (q.glass && q.show.includes(mode)) { bind(q.b); gl.drawArrays(gl.TRIANGLES, 0, q.n); } gl.depthMask(true);
  }
  // ---------- turning and zooming ----------
  const fingers = new Map(); let gap = 0; const zoom = k => { goal.zoom = Math.min(8, Math.max(.5, goal.zoom * k)); }, turn = (a, b) => { goal.yaw += a; goal.pitch = Math.max(-1.5, Math.min(1.5, goal.pitch + b)); };
  canvas.addEventListener('pointerdown', e => { fingers.set(e.pointerId, [e.clientX, e.clientY]); canvas.setPointerCapture(e.pointerId); gap = 0; });
  canvas.addEventListener('pointermove', e => {
    const was = fingers.get(e.pointerId); if (!was) return; const now = [e.clientX, e.clientY]; fingers.set(e.pointerId, now);
    if (fingers.size > 1) { const [a, b] = [...fingers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap) zoom(d / gap); gap = d; } else turn((was[0] - now[0]) * .008, e.pointerType === 'touch' ? 0 : (now[1] - was[1]) * .008);
  });
  for (const k of ['pointerup', 'pointercancel']) canvas.addEventListener(k, e => { fingers.delete(e.pointerId); gap = 0; });
  canvas.addEventListener('wheel', e => { if (!e.ctrlKey && document.activeElement !== canvas) return; e.preventDefault(); zoom(Math.exp(-e.deltaY * .0015)); }, { passive: false });
  canvas.addEventListener('keydown', e => { const k = { ArrowLeft: [-.12, 0], ArrowRight: [.12, 0], ArrowUp: [0, .12], ArrowDown: [0, -.12] }[e.key]; if (k) { turn(...k); e.preventDefault(); } else if (e.key === '+' || e.key === '=') zoom(1.2); else if (e.key === '-') zoom(1 / 1.2); });
  let seen = true; const io = new IntersectionObserver(e => { seen = e[0].isIntersecting; }); io.observe(canvas); const ro = new ResizeObserver(() => { dirty = true; }); ro.observe(canvas);
  const still = matchMedia('(prefers-reduced-motion:reduce)');
  const loop = t => { if (seen) { const k = still.matches ? 1 : 1 - Math.exp(-Math.min(.1, (t - last) / 1000) * 9); for (const n in goal) if (Math.abs(goal[n] - cam[n]) > 1e-4) { cam[n] += (goal[n] - cam[n]) * k; dirty = true; } if (!still.matches) { clock += Math.min(.05, (t - last) / 1000); dirty = true; } if (dirty) { dirty = false; draw(); } } last = t; requestAnimationFrame(loop); }; requestAnimationFrame(loop);
  canvas.addEventListener('webglcontextlost', e => e.preventDefault()); canvas.addEventListener('webglcontextrestored', () => location.reload());
  return { set, mode: m => { mode = m; goal = { ...VIEWS[m] }; dirty = true; }, sky: c => { light = c.map(q => q.map(v => v / 255)); dirty = true; }, zoom, home: () => { goal = { ...VIEWS[mode] }; }, enter: () => { const v = VIEWS[mode]; cam = { ...v, yaw: v.yaw - .7, zoom: v.zoom * .9 }; goal = { ...v }; dirty = true; } };
}
