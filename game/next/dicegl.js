/* Real 3D dice, drawn with WebGL on one canvas over the felt.
   Each die is a single smooth mesh: a cube whose edges and corners are rounded (every point sits on a
   rounded-box surface), with recessed pips painted by the shader, lit by one key light with a soft
   specular highlight, and a soft contact shadow on the felt that spreads and lightens as the die lifts.
   table.js still owns all the motion; it hands this renderer each die's position, lift and 3D rotation. */
window.DiceGL = (() => {
  const VS = `
attribute vec3 aPos; attribute vec3 aNrm; attribute vec2 aUV; attribute float aFace;
uniform mat3 uM; uniform vec2 uC; uniform float uH; uniform float uLift; uniform float uP; uniform vec2 uRes; uniform float uZ;
varying vec3 vN; varying vec2 vUV; varying float vFace;
void main() {
  vec3 w = uM * (aPos * uH);
  float z = w.z - uH;                       // the face toward you sits on the table's surface plane
  float f = uP / (uP - z);                  // the same perspective the old CSS dice had
  vec2 scr = uC + w.xy * f * uLift;
  vN = uM * aNrm; vUV = aUV; vFace = aFace;
  vec2 clip = scr / uRes * 2.0 - 1.0; clip.y = -clip.y;
  gl_Position = vec4(clip, clamp(uZ - z / (uH * 8.0), 0.0, 1.0), 1.0);
}`;
  const FS = `
#ifdef GL_OES_standard_derivatives
#extension GL_OES_standard_derivatives : enable
#endif
precision mediump float;
uniform vec3 uBody; uniform vec3 uPip; uniform float uAlpha;
varying vec3 vN; varying vec2 vUV; varying float vFace;
float pd(vec2 p, vec2 c) { return length(p - c); }
float pips(float f, vec2 p) {
  float a = 0.375, b = 0.4, d = 9.0;
  if (f < 1.5) d = pd(p, vec2(0.0));
  else if (f < 2.5) d = min(pd(p, vec2(-a, -a)), pd(p, vec2(a, a)));
  else if (f < 3.5) d = min(min(pd(p, vec2(-b, -b)), pd(p, vec2(0.0))), pd(p, vec2(b, b)));
  else if (f < 4.5) d = min(min(pd(p, vec2(-a, -a)), pd(p, vec2(a, -a))), min(pd(p, vec2(-a, a)), pd(p, vec2(a, a))));
  else if (f < 5.5) d = min(min(min(pd(p, vec2(-b, -b)), pd(p, vec2(b, -b))), pd(p, vec2(0.0))), min(pd(p, vec2(-b, b)), pd(p, vec2(b, b))));
  else d = min(min(min(pd(p, vec2(-a, -0.45)), pd(p, vec2(a, -0.45))), min(pd(p, vec2(-a, 0.0)), pd(p, vec2(a, 0.0)))), min(pd(p, vec2(-a, 0.45)), pd(p, vec2(a, 0.45))));
  return d;
}
void main() {
  vec3 N = normalize(vN);
  float d = pips(vFace, vUV), r = 0.18;
#ifdef GL_OES_standard_derivatives
  float aa = max(fwidth(d), 0.004) * 1.2;
#else
  float aa = 0.02;
#endif
  float inPip = 1.0 - smoothstep(r - aa, r + aa, d);
  float bowl = smoothstep(0.0, r, d);                    // pips are little dimples: darker toward their rim
  vec3 L = normalize(vec3(-0.35, -0.55, 0.76)), V = vec3(0.0, 0.0, 1.0), H = normalize(L + V);
  float diff = max(dot(N, L), 0.0);
  float spec = pow(max(dot(N, H), 0.0), 60.0);
  float fill = max(dot(N, normalize(vec3(0.5, 0.3, 0.6))), 0.0) * 0.12;   // a little bounce light from the felt side
  vec3 body = uBody * (0.5 + 0.56 * diff + fill);
  vec3 pip = uPip * (0.55 + 0.45 * diff) * (0.75 + 0.25 * bowl);
  vec3 col = mix(body, pip, inPip) + vec3(1.0) * spec * (0.32 - 0.24 * inPip);
  col *= 1.0 - 0.10 * pow(1.0 - max(N.z, 0.0), 2.0);   // edges turning away read a touch deeper
  gl_FragColor = vec4(col * uAlpha, uAlpha);
}`;
  const SVS = `
attribute vec2 aQ; uniform vec2 uC; uniform vec2 uR; uniform vec2 uRes; varying vec2 vQ;
void main() { vQ = aQ; vec2 scr = uC + aQ * uR; vec2 clip = scr / uRes * 2.0 - 1.0; clip.y = -clip.y; gl_Position = vec4(clip, 0.999, 1.0); }`;
  const SFS = `
precision mediump float; uniform float uA; varying vec2 vQ;
void main() { float r = length(vQ); float a = uA * (1.0 - smoothstep(0.35, 1.0, r)); gl_FragColor = vec4(0.0, 0.0, 0.0, a); }`;

  // The die's surface: start from a finely divided cube and move every point onto a rounded box.
  // Points are packed tighter near the edges so the rounding is smooth.
  function mesh(N, r) {
    const rad = d => d * Math.PI / 180, cs = a => [Math.cos(rad(a)), Math.sin(rad(a))];
    const Rx = a => { const [c, s] = cs(a); return [[1, 0, 0], [0, c, -s], [0, s, c]]; };
    const Ry = a => { const [c, s] = cs(a); return [[c, 0, s], [0, 1, 0], [-s, 0, c]]; };
    const I = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    const PLACE = {1: I, 2: Ry(90), 3: Rx(90), 4: Rx(-90), 5: Ry(-90), 6: Ry(180)}; // same layout as the CSS die
    const v = [], idx = [], k = 1 - r, grid = t => Math.sin(t * Math.PI / 2);
    for (let f = 1; f <= 6; f++) {
      const R = PLACE[f], base = v.length / 9;
      for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
        const u = grid(-1 + 2 * i / N), w = grid(-1 + 2 * j / N);
        const p = [0, 1, 2].map(a => R[a][0] * u + R[a][1] * w + R[a][2]);
        const c = p.map(x => Math.max(-k, Math.min(k, x))), n = p.map((x, a) => x - c[a]), l = Math.hypot(...n) || 1;
        const nn = n.map(x => x / l), pos = c.map((x, a) => x + nn[a] * r);
        const flat = Math.hypot(...n) < 1e-6; const nrm = flat ? [R[0][2], R[1][2], R[2][2]] : nn;
        v.push(...pos, ...nrm, u, w, f);
      }
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const a = base + j * (N + 1) + i, b = a + 1, c = a + N + 1, d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    }
    return {v: new Float32Array(v), i: new Uint16Array(idx)};
  }

  const colorCache = new Map();
  function rgb(str) {
    str = (str || '').trim(); if (colorCache.has(str)) return colorCache.get(str);
    const el = document.createElement('i'); el.style.color = str; el.style.display = 'none'; document.body.appendChild(el);
    const m = getComputedStyle(el).color.match(/[\d.]+/g) || [255, 255, 255]; el.remove();
    const c = [m[0] / 255, m[1] / 255, m[2] / 255]; colorCache.set(str, c); return c;
  }

  return function create(root) {
    const cv = document.createElement('canvas'); cv.className = 'dicegl'; cv.setAttribute('aria-hidden', 'true');
    const gl = cv.getContext('webgl', {alpha: true, antialias: true, premultipliedAlpha: true}) || cv.getContext('experimental-webgl');
    if (!gl) return null;
    gl.getExtension('OES_standard_derivatives');
    const prog = (vs, fs) => {
      const p = gl.createProgram();
      [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].forEach(([t, src]) => { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); gl.attachShader(p, s); });
      gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); return p;
    };
    const m = mesh(18, 0.22);
    let P, S, vb, ib, qb, loc, u, su, lost = false;
    function init() {
      P = prog(VS, FS); S = prog(SVS, SFS);
      vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, m.v, gl.STATIC_DRAW);
      ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.i, gl.STATIC_DRAW);
      qb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, qb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      const A = n => gl.getAttribLocation(P, n), U = (p, n) => gl.getUniformLocation(p, n);
      loc = {pos: A('aPos'), nrm: A('aNrm'), uv: A('aUV'), face: A('aFace'), q: gl.getAttribLocation(S, 'aQ')};
      u = {}; ['uM', 'uC', 'uH', 'uLift', 'uP', 'uRes', 'uZ', 'uBody', 'uPip', 'uAlpha'].forEach(n => { u[n] = U(P, n); });
      su = {}; ['uC', 'uR', 'uRes', 'uA'].forEach(n => { su[n] = U(S, n); });
    }
    try { init(); } catch (e) { console.warn('dice renderer unavailable', e); return null; }
    // Phones can take the graphics chip away while another app is open. Without this the dice stay invisible afterwards.
    cv.addEventListener('webglcontextlost', ev => { ev.preventDefault(); lost = true; });
    cv.addEventListener('webglcontextrestored', () => { try { init(); lost = false; dirty(); } catch (e) {} });
    let W = 0, Hh = 0, dpr = 1, source = () => [], queued = false, warm = false, C = null, Cat = 0;
    const GHOST = {M: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], size: 2, x: -20, y: -20, s: 1, alpha: 0, el: {classList: {contains: () => false}}};

    function size(w, h) {
      dpr = Math.min(2.5, window.devicePixelRatio || 1); W = w; Hh = h;
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); cv.style.width = w + 'px'; cv.style.height = h + 'px';
      draw();
    }
    function draw() {
      queued = false; if (!W || lost) return;
      gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(0, 0, 0, 0); gl.clearDepth(1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      const list = source().filter(e => e.M && e.size);
      if (!warm) { warm = true; list.push(GHOST); } // the first die drawn makes the phone build its drawing code, so do that before the first roll
      if (!C || performance.now() - Cat > 400) { Cat = performance.now(); const cs = getComputedStyle(root), col = n => rgb(cs.getPropertyValue(n)); C = {hi: col('--die-hi'), pip: col('--pip'), acc: col('--accent'), on: col('--on-accent'), good: col('--die-good'), gold: col('--die-gold')}; }
      // contact shadows first: tight and dark on the felt, wider and fainter as the die rises
      gl.useProgram(S); gl.disable(gl.DEPTH_TEST);
      gl.bindBuffer(gl.ARRAY_BUFFER, qb); gl.enableVertexAttribArray(loc.q); gl.vertexAttribPointer(loc.q, 2, gl.FLOAT, false, 0, 0);
      gl.uniform2f(su.uRes, W, Hh);
      for (const e of list) {
        const lift = Math.max(0, e.s - 1), h = e.size / 2, a = (e.alpha ?? 1) * 0.5 / (1 + lift * 5);
        gl.uniform2f(su.uC, e.x + h + h * (0.12 + lift * 1.4), e.y + h + h * (0.22 + lift * 2.2));
        gl.uniform2f(su.uR, h * (1.25 + lift * 1.6), h * (1.25 + lift * 1.6)); gl.uniform1f(su.uA, a);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
      gl.disableVertexAttribArray(loc.q);
      // the dice
      gl.useProgram(P); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
      gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
      [[loc.pos, 3, 0], [loc.nrm, 3, 12], [loc.uv, 2, 24], [loc.face, 1, 32]].forEach(([l, n, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, 36, o); });
      gl.uniform2f(u.uRes, W, Hh);
      list.forEach((e, k) => {
        const h = e.size / 2, M = e.M, cl = e.el.classList;
        gl.uniformMatrix3fv(u.uM, false, new Float32Array([M[0][0], M[1][0], M[2][0], M[0][1], M[1][1], M[2][1], M[0][2], M[1][2], M[2][2]]));
        gl.uniform2f(u.uC, e.x + h, e.y + h); gl.uniform1f(u.uH, h); gl.uniform1f(u.uLift, e.s); gl.uniform1f(u.uP, e.size * 4.5);
        gl.uniform1f(u.uZ, 0.6 - Math.min(0.5, Math.max(0, e.s - 1) * 1.5) - k * 0.0005);
        const body = cl.contains('hot') ? C.acc : cl.contains('hl-good') ? C.good : cl.contains('hl-neutral') ? C.gold : C.hi;
        gl.uniform3fv(u.uBody, body); gl.uniform3fv(u.uPip, cl.contains('hot') ? C.on : C.pip);
        gl.uniform1f(u.uAlpha, e.alpha ?? 1);
        gl.drawElements(gl.TRIANGLES, m.i.length, gl.UNSIGNED_SHORT, 0);
      });
    }
    const dirty = () => { if (!queued) { queued = true; requestAnimationFrame(draw); } };
    root.insertBefore(cv, root.querySelector('.dlayer'));
    return {size, dirty, draw, setSource(f) { source = f; }, destroy() { cv.remove(); }};
  };
})();
