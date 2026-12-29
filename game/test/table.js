/* A real six-sided die: a 3D cube with fixed faces (opposites add to 7). It tumbles as a solid object
   and comes to rest with the rolled number facing up. Nothing ever swaps the number on a face. */
window.Dice3D = (() => {
  const PIPS = {1: [[20, 20]], 2: [[12.5, 12.5], [27.5, 27.5]], 3: [[12, 12], [20, 20], [28, 28]], 4: [[12.5, 12.5], [27.5, 12.5], [12.5, 27.5], [27.5, 27.5]], 5: [[12, 12], [28, 12], [20, 20], [12, 28], [28, 28]], 6: [[12.5, 11], [27.5, 11], [12.5, 20], [27.5, 20], [12.5, 29], [27.5, 29]]};
  const PLACE = {1: '', 2: 'rotateY(90deg)', 3: 'rotateX(90deg)', 4: 'rotateX(-90deg)', 5: 'rotateY(-90deg)', 6: 'rotateY(180deg)'};
  const ORIENT = {1: 'rotateX(0deg)', 2: 'rotateY(-90deg)', 3: 'rotateX(-90deg)', 4: 'rotateX(90deg)', 5: 'rotateY(90deg)', 6: 'rotateY(180deg)'};
  const svg = n => `<svg viewBox="0 0 40 40" aria-hidden="true">${PIPS[n].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.7"/>`).join('')}</svg>`;
  // A slightly smaller solid cube sits inside the six rounded faces. It fills the rounded edges and corners,
  // so a tumbling die shows smooth die-coloured edges instead of gaps.
  const faces = () => [1, 2, 3, 4, 5, 6].map(n => `<span class="inner" style="transform:${PLACE[n]} translateZ(calc(var(--s) * 0.47))"></span>`).join('')
    + [1, 2, 3, 4, 5, 6].map(n => `<span class="face f${n}" style="transform:${PLACE[n]} translateZ(calc(var(--s) / 2))">${svg(n)}</span>`).join('');
  const rad = d => d * Math.PI / 180, cs = a => [Math.cos(rad(a)), Math.sin(rad(a))];
  const Rx = a => { const [c, s] = cs(a); return [[1, 0, 0], [0, c, -s], [0, s, c]]; };
  const Ry = a => { const [c, s] = cs(a); return [[c, 0, s], [0, 1, 0], [-s, 0, c]]; };
  const Rz = a => { const [c, s] = cs(a); return [[c, -s, 0], [s, c, 0], [0, 0, 1]]; };
  const mul = (A, B) => A.map(r => [0, 1, 2].map(j => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j]));
  const OM = {1: Rx(0), 2: Ry(-90), 3: Rx(-90), 4: Rx(90), 5: Ry(90), 6: Ry(180)};
  const NRM = {1: [0, 0, 1], 2: [1, 0, 0], 3: [0, -1, 0], 4: [0, 1, 0], 5: [-1, 0, 0], 6: [0, 0, -1]};
  const L = (() => { const v = [-.36, -.5, .79], n = Math.hypot(...v); return v.map(x => x / n); })();
  function toQ(M) {
    const tr = M[0][0] + M[1][1] + M[2][2]; let s;
    if (tr > 0) { s = Math.sqrt(tr + 1) * 2; return [.25 * s, (M[2][1] - M[1][2]) / s, (M[0][2] - M[2][0]) / s, (M[1][0] - M[0][1]) / s]; }
    if (M[0][0] > M[1][1] && M[0][0] > M[2][2]) { s = Math.sqrt(1 + M[0][0] - M[1][1] - M[2][2]) * 2; return [(M[2][1] - M[1][2]) / s, .25 * s, (M[0][1] + M[1][0]) / s, (M[0][2] + M[2][0]) / s]; }
    if (M[1][1] > M[2][2]) { s = Math.sqrt(1 + M[1][1] - M[0][0] - M[2][2]) * 2; return [(M[0][2] - M[2][0]) / s, (M[0][1] + M[1][0]) / s, .25 * s, (M[1][2] + M[2][1]) / s]; }
    s = Math.sqrt(1 + M[2][2] - M[0][0] - M[1][1]) * 2; return [(M[1][0] - M[0][1]) / s, (M[0][2] + M[2][0]) / s, (M[1][2] + M[2][1]) / s, .25 * s];
  }
  const toM = ([w, x, y, z]) => [[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]];
  function slerp(a, b, t) {
    let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
    if (d < 0) { b = b.map(v => -v); d = -d; }
    if (d > .9995) { const r = a.map((v, i) => v + (b[i] - v) * t), n = Math.hypot(...r); return r.map(v => v / n); }
    const th = Math.acos(d), s = Math.sin(th), wa = Math.sin((1 - t) * th) / s, wb = Math.sin(t * th) / s;
    return a.map((v, i) => wa * v + wb * b[i]);
  }
  // Resting with face n up, turned rz degrees on the table.
  const rest = (n, rz = 0) => toQ(mul(Rz(rz), OM[n]));
  const random = () => toQ(mul(Rz(Math.random() * 360), mul(Rx(Math.random() * 360), Ry(Math.random() * 360))));
  // Orientation q, plus `a` degrees of rolling along direction `phi` (a whole number of turns adds no net change).
  function pose(q, phi, a) {
    let M = toM(q);
    if (a) M = mul(mul(Rz(phi), mul(Ry(a), Rz(-phi))), M);
    const css = `translateZ(calc(var(--s) / -2)) matrix3d(${M[0][0]},${M[1][0]},${M[2][0]},0,${M[0][1]},${M[1][1]},${M[2][1]},0,${M[0][2]},${M[1][2]},${M[2][2]},0,0,0,0,1)`;
    const shade = [1, 2, 3, 4, 5, 6].map(f => { const n = NRM[f], v = [0, 1, 2].map(i => M[i][0] * n[0] + M[i][1] * n[1] + M[i][2] * n[2]), d = v[0] * L[0] + v[1] * L[1] + v[2] * L[2]; return Math.min(.6, Math.max(0, .6 * (1 - d / L[2]))); });
    return {css, shade};
  }
  const mat = (q, phi, a) => { let M = toM(q); if (a) M = mul(mul(Rz(phi), mul(Ry(a), Rz(-phi))), M); return M; };
  return {PIPS, ORIENT, faces, rest, random, slerp, pose, mat};
})();

/* The play table: a fixed-size felt with six lanes (row 6 far, row 1 near).
   Dice are real objects that keep their identity, so every change is a visible movement:
   thrown onto the felt, tumbling, then sliding into their lane one by one. Nothing pops in or out. */
window.DiceTable = (root, opts = {}) => {
  const D3 = window.Dice3D;
  // Rolling is the game, so dice always roll, even on a phone set to Reduce Motion. Anyone who wants them still can turn it off in the menu.
  const still = () => document.documentElement.classList.contains('still');
  root.classList.add('felt');
  root.innerHTML = '<div class="lanes"></div><div class="atray" aria-hidden="true"></div><div class="thead"><span class="ah">Anchors</span><span class="xh">Extras →</span></div><div class="gtray"></div><div class="dlayer"></div>';
  // Real 3D dice on one WebGL canvas when the device supports it; otherwise the CSS dice below.
  const R = window.DiceGL ? window.DiceGL(root) : null;
  if (R) root.classList.add('gl');
  let fading = [];
  const lanesEl = root.querySelector('.lanes'), dl = root.querySelector('.dlayer'), tray = root.querySelector('.gtray'), atray = root.querySelector('.atray'), thead = root.querySelector('.thead');
  let G = {W: 0, H: 0, pad: 14, top: 30, labelW: 54, laneH: 60, size: 40, gap: 6, inset: 6, wall: 14};
  const dice = new Map(), gdice = [];
  let state = {key: null, dice: null}, gkey = null, raf = null, busyUntil = 0, decorTimer = null;

  const ease = {out: p => 1 - Math.pow(1 - p, 3), inout: p => (p < .5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2), lin: p => p};
  // Slot 0 (the anchor) sits inside the metal tray; extras start past the tray wall.
  const slotXY = (lane, slot) => ({x: G.pad + G.labelW + (slot === 0 ? G.inset : G.size + 2 * G.inset + G.wall + (slot - 1) * (G.size + G.gap)), y: G.top + (6 - lane) * G.laneH + (G.laneH - G.size) / 2});
  const now = () => performance.now();

  let cols = 6;
  const colsFor = list => Math.max(6, ...[1, 2, 3, 4, 5, 6].map(f => list.filter(d => d.lane === f).length + 1));
  function geom() {
    const W = root.clientWidth, H = root.clientHeight; if (!W || !H) return;
    const pad = Math.max(8, Math.min(18, W * 0.025)), labelW = W < 460 ? 30 : 56, top = pad + 18, laneH = (H - top - pad) / 6;
    // Dice are sized for the longest row on the table (6 slots normally, more after a big first roll),
    // so phones get big, easy-to-tap dice instead of room for 10 in a row that almost never happens.
    const size = Math.max(22, Math.min(56, laneH * 0.7, (W - 2 * pad - labelW - 6) / (1.68 + (cols - 1) * 1.16)));
    G = {W, H, pad, top, labelW, laneH, size, gap: size * 0.16, inset: Math.max(4, size * 0.14), wall: Math.max(10, size * 0.4)};
    lanesEl.innerHTML = [6, 5, 4, 3, 2, 1].map(f => {
      const y = top + (6 - f) * laneH, p = slotXY(f, 0);
      return `<div class="lane" data-lane="${f}" style="top:${y}px;height:${laneH}px"><span class="lab" style="width:${labelW}px;left:${pad}px"><b>${f}</b>${f === 6 ? '<i>far</i>' : f === 1 ? '<i>near</i>' : ''}</span><span class="ph" style="left:${p.x}px;top:${(laneH - G.size) / 2}px;width:${G.size}px;height:${G.size}px"></span></div>`;
    }).join('');
    const ax = pad + labelW, aw = size + 2 * G.inset;
    atray.style.cssText = `left:${ax}px;top:${top + 2}px;width:${aw}px;height:${6 * laneH - 4}px`;
    atray.innerHTML = [1, 2, 3, 4, 5].map(k => `<i class="dv" style="top:${k * laneH - 2}px"></i>`).join('');
    dl.style.setProperty('--s', size + 'px');
    if (R) R.size(W, H);
    thead.style.cssText = `top:${pad - 4}px;left:0;right:0`;
    thead.querySelector('.ah').style.cssText = `left:${ax}px;width:${aw}px`;
    thead.querySelector('.ah').textContent = aw < 52 ? 'Anchor' : 'Anchors';
    thead.querySelector('.xh').style.left = `${Math.max(ax + aw + G.wall, ax + aw / 2 + 34)}px`;
    for (const e of dice.values()) if (!e.segs) { const p = slotXY(e.lane, e.slot); put(e, p.x, p.y, 1, e.q, 0, 0); }
    layoutTray(false); decorate();
  }
  const ro = new ResizeObserver(() => geom()); ro.observe(root);
  if (R) R.setSource(() => {
    const t = now(), out = []; let moving = false;
    for (const e of [...dice.values(), ...gdice]) {
      const tgt = e.el.classList.contains('dim') ? 0.33 : 1;
      e.alpha = e.alpha == null ? tgt : e.alpha + (tgt - e.alpha) * 0.18;
      if (Math.abs(tgt - e.alpha) > 0.01) moving = true; else e.alpha = tgt;
      e.size = G.size; out.push(e);
    }
    fading = fading.filter(f => t - f.t0 < 350); fading.forEach(f => { f.e.alpha = 1 - (t - f.t0) / 350; f.e.size = G.size; out.push(f.e); moving = true; });
    if (moving) R.dirty();
    return out;
  });

  // Position on the table (x, y, lift scale) and the die's 3D orientation (q, plus `a` degrees of roll toward phi).
  function put(e, x, y, s, q, a, phi) {
    e.x = x; e.y = y; e.s = s; e.q = q; e.a = a; e.phi = phi;
    e.el.style.transform = `translate(${x}px,${y}px) scale(${s})`;
    if (R) { e.M = D3.mat(q, phi, a); R.dirty(); return; }
    const p = D3.pose(q, phi, a); e.cube.style.transform = p.css;
    p.shade.forEach((v, i) => { if (Math.abs((e.sh[i] || 0) - v) > .01) { e.sh[i] = v; e.fc[i].style.setProperty('--sh', v.toFixed(2)); e.ic[i].style.setProperty('--sh', v.toFixed(2)); } });
  }
  function mk(cls) {
    const el = document.createElement('div'); el.className = 'tdie ' + cls; el.setAttribute('role', 'img');
    if (R) return {el, cube: null, fc: [], ic: [], sh: []}; // drawn on the canvas; the element is just for taps, rings and glow
    el.innerHTML = `<div class="cube">${D3.faces()}</div>`;
    return {el, cube: el.firstChild, fc: [...el.querySelectorAll('.face')], ic: [...el.querySelectorAll('.inner')], sh: []};
  }

  // Scatter points across the felt for a toss, spread so dice don't pile up.
  function scatter(n) {
    const pts = [], minD = G.size * 1.25, x0 = slotXY(1, 1).x + G.size * 0.3, x1 = G.W - G.pad - G.size * 1.2, y0 = G.top + G.laneH * 0.2, y1 = G.H - G.pad - G.size * 1.3;
    for (let i = 0; i < n; i++) {
      let best = null, bestD = -1;
      for (let t = 0; t < 40; t++) { const p = {x: x0 + Math.random() * Math.max(10, x1 - x0), y: y0 + Math.random() * Math.max(10, y1 - y0)}; const d = Math.min(Infinity, ...pts.map(q => Math.hypot(q.x - p.x, q.y - p.y))); if (d > bestD) { best = p; bestD = d; } if (d >= minD) break; }
      pts.push(best);
    }
    return pts;
  }
  // segs: [{t0, t1, to:{x,y,r,s}, e:'out', arc}] each starting from where the previous ended.
  function track(e, segs, stopAt, face) {
    let from = {x: e.x, y: e.y, s: e.s, q: e.q, a: 0};
    e.segs = segs.map(sg => { const to = {q: from.q, a: 0, ...sg.to}, s2 = {...sg, from, to}; from = to; return s2; });
    e.stopAt = stopAt; e.landed = false;
    e.made = now();
    busyUntil = Math.max(busyUntil, segs[segs.length - 1].t1, stopAt);
    if (calm()) { if (!raf) { raf = -1; queueMicrotask(settle); } return; }
    if (!raf) raf = requestAnimationFrame(tick);
  }
  // Browsers stop animations on a hidden page. Everything goes straight to where it ends up, so the game doesn't wait for dice nobody sees.
  const calm = () => still() || document.hidden || !!(opts.instant && opts.instant());
  function settle() {
    if (!raf || !root.isConnected) return; cancelAnimationFrame(raf);
    for (const e of [...dice.values(), ...gdice]) e.made = 0; // no sounds
    tick(0, true);
  }
  const onHide = () => { if (document.hidden) settle(); };
  document.addEventListener('visibilitychange', onHide);
  function tick(_, finish) {
    raf = null; const t = finish === true ? Infinity : now(); let active = false;
    // A roll starts with its first picture. If the phone was busy for a moment, the whole throw moves back, so none of it is skipped.
    // Each touchdown makes its own sound, softer with each bounce, set on the audio clock from that same moment.
    let lag = 0; const fresh = [...dice.values(), ...gdice].filter(e => e.segs && e.made);
    for (const e of fresh) {
      const d = Math.max(0, t - e.made); lag = Math.max(lag, d); e.made = 0; e.stopAt += d;
      for (const g of e.segs) { g.t0 += d; g.t1 += d; if (g.snd && window.TDSound) TDSound.hit(g.snd, e.tone, (g.t1 - t) / 1000); }
    }
    busyUntil += lag;
    for (const e of [...dice.values(), ...gdice]) {
      if (!e.segs) continue;
      const last = e.segs[e.segs.length - 1], sg = e.segs.find(s => t < s.t1) || last;
      const p = sg.t1 > sg.t0 ? Math.min(1, Math.max(0, (t - sg.t0) / (sg.t1 - sg.t0))) : 1, k = (ease[sg.e] || ease.out)(p);
      const f = sg.from, to = sg.to, lerp = (a, b) => a + (b - a) * k;
      put(e, lerp(f.x, to.x), lerp(f.y, to.y) - (sg.arc ? Math.sin(Math.PI * p) * sg.arc : 0), lerp(f.s, to.s) + (sg.hop ? Math.sin(Math.PI * p) * sg.hop : 0), D3.slerp(f.q, to.q, k), lerp(f.a, to.a), sg.phi || 0);
      if (!e.landed && t >= e.stopAt) { e.landed = true; e.el.classList.remove('land'); e.el.getBoundingClientRect(); e.el.classList.add('land'); }
      if (t < last.t1 || t < e.stopAt) active = true;
      else { e.segs = null; if (e.gone) { e.el.remove(); dice.delete(e.id); if (R) R.dirty(); } }
    }
    if (active) raf = requestAnimationFrame(tick);
    else { busyUntil = Math.min(busyUntil, now()); decorate(); if (opts.onIdle) opts.onIdle(); } // nothing is moving, so nothing is busy
  }
  const busy = () => now() < busyUntil || !!raf;

  // A thrown die: it comes down onto the felt, then makes a few shorter, lower bounces before it stops.
  // It tumbles the whole way and settles showing its number; each touchdown is a sound, each one softer.
  function bounce(S, R, t0, {q0, q1, turns, phi, drop = 1.3, speed = 1}) {
    const D = [0.6, 0.86, 0.96, 1], DUR = [340, 190, 120, 70], HOP = [0, 0.2, 0.09, 0.035], SND = [1, 0.42, 0.18, 0.07], ROT = [0.72, 0.92, 0.985, 1];
    const v = 0.85 + Math.random() * 0.3, hard = 0.75 + Math.random() * 0.25, segs = []; let t = t0;
    D.forEach((d, k) => {
      const t1 = t + DUR[k] * v * speed, jitter = k ? (Math.random() - .5) * G.size * 0.12 : 0;
      segs.push({t0: t, t1, e: 'lin', phi, hop: HOP[k], snd: SND[k] * hard, arc: k ? HOP[k] * G.size * 0.35 : 0,
        to: {x: S.x + (R.x - S.x) * d + (k < 3 ? jitter : 0), y: S.y + (R.y - S.y) * d + (k < 3 ? jitter : 0), s: k ? 1 : 1, q: D3.slerp(q0, q1, ROT[k]), a: turns * (1 - ROT[k])}});
      t = t1;
    });
    segs[0].dropFrom = drop;
    return {segs, rest: t};
  }
  function throwDie(e, S, R, t0, o, after = []) {
    put(e, S.x, S.y, o.drop || 1.3, o.q0, o.turns, o.phi);
    const b = bounce(S, R, t0, o);
    track(e, b.segs.concat(after), b.rest);
    e.segs[0].from = {...e.segs[0].from, a: o.turns, s: o.drop || 1.3};
    return b.rest;
  }
  function toss(list) {
    const t0 = now(), pts = scatter(list.length);
    list.forEach((d, i) => {
      const e = {id: d.id, ...mk('die'), lane: d.lane, slot: d.slot, face: d.face}; dl.appendChild(e.el); dice.set(d.id, e);
      const end = slotXY(d.lane, d.slot), sc = pts[i], sx = G.W * (0.3 + Math.random() * 0.4), sy = G.H + G.size * 1.2;
      if (calm()) { put(e, end.x, end.y, 1, D3.rest(d.face), 0, 0); return; }
      // Thrown in from the near edge, it bounces to a stop showing its number, sits, then slides to its row.
      e.tone = Math.random();
      const askew = (Math.random() - .5) * 70, phi = Math.atan2(sc.y - sy, sc.x - sx) * 180 / Math.PI, turns = -360 * (2 + (Math.random() * 2 | 0));
      const start = t0 + i * 40 + Math.random() * 120, rest = start + 720, stop = Math.max(rest + 220, t0 + 1250 + i * 110), slide = stop + 300;
      throwDie(e, {x: sx, y: sy}, sc, start, {q0: D3.random(), q1: D3.rest(d.face, askew), turns, phi},
        [{t0: rest + 1, t1: stop, to: {x: sc.x, y: sc.y, s: 1}, e: 'lin'}, {t0: stop, t1: slide, to: {x: end.x, y: end.y, s: 1, q: D3.rest(d.face, 0)}, e: 'inout', arc: G.size * 0.18}]);
      if (start > t0) { e.segs.unshift({t0, t1: start, from: {x: sx, y: sy, s: 1.3, q: e.q, a: turns}, to: {x: sx, y: sy, s: 1.3, q: e.q, a: turns}, e: 'lin'}); }
    });
  }
  // One die: thrown onto the open mat, lands showing its number, then slides into its row.
  function hop(e, d) {
    const t0 = now(), end = slotXY(d.lane, d.slot);
    e.lane = d.lane; e.slot = d.slot; e.face = d.face; e.el.classList.remove('hot', 'hl-good', 'hl-neutral', 'dim', 'anchor');
    if (calm()) { put(e, end.x, end.y, 1, D3.rest(d.face), 0, 0); return; }
    if (e.dropped) {
      e.dropped = false; if (e.tone == null) e.tone = Math.random();
      const here = {x: e.x, y: e.y}, b = bounce(here, {x: here.x + G.size * 0.3, y: here.y - G.size * 0.2}, t0, {q0: e.q, q1: D3.rest(d.face, (Math.random() - .5) * 50), turns: -360, phi: -40, drop: 1.18, speed: 0.6});
      track(e, b.segs.concat([{t0: b.rest + 1, t1: b.rest + 200, to: {x: here.x, y: here.y, s: 1}, e: 'lin'}, {t0: b.rest + 200, t1: b.rest + 500, to: {x: end.x, y: end.y, s: 1, q: D3.rest(d.face, 0)}, e: 'inout', arc: G.size * 0.15}]), b.rest);
      e.segs[0].from = {...e.segs[0].from, a: -360};
      return;
    }
    const xMin = Math.min(G.W - G.pad - G.size * 2, slotXY(1, 6).x), xMax = G.W - G.pad - G.size * 1.1;
    const spot = {x: xMin + Math.random() * Math.max(4, xMax - xMin), y: Math.min(G.H - G.pad - G.size, Math.max(G.top, (e.y + end.y) / 2 + (Math.random() - .5) * G.laneH * 1.5)), s: 1, q: D3.rest(d.face, (Math.random() - .5) * 70), a: 0};
    const phi = Math.atan2(spot.y - e.y, spot.x - e.x) * 180 / Math.PI, turns = -360 * (1 + (Math.random() * 2 | 0));
    e.el.classList.add('lift'); if (e.tone == null) e.tone = Math.random();
    // Picked up, thrown across the felt, it bounces to a stop on its number, then slides back into a row.
    const up = {x: e.x, y: e.y - G.size * 0.15}, q0 = e.q, b = bounce(up, spot, t0 + 130, {q0, q1: spot.q, turns, phi, drop: 1.32, speed: 0.95});
    track(e, [{t0, t1: t0 + 130, to: {x: up.x, y: up.y, s: 1.32, q: q0, a: 0}, e: 'out'}].concat(b.segs,
      [{t0: b.rest + 1, t1: b.rest + 240, to: {x: spot.x, y: spot.y, s: 1}, e: 'lin'}, {t0: b.rest + 240, t1: b.rest + 560, to: {x: end.x, y: end.y, s: 1, q: D3.rest(d.face, 0)}, e: 'inout', arc: G.size * 0.18}]), b.rest);
    e.segs[1].from = {...e.segs[1].from, a: turns}; // a=0 and a=whole turns are the same pose, so this is seamless
    setTimeout(() => e.el.classList.remove('lift'), 500);
  }
  function sweep() {
    const t0 = now();
    for (const e of dice.values()) { e.gone = true; e.el.classList.remove('hot', 'hl-good', 'hl-neutral', 'dim', 'anchor'); track(e, [{t0, t1: t0 + (still() ? 0 : 420 + Math.random() * 120), to: {x: e.x + (Math.random() - .5) * G.size, y: G.H + G.size * 1.5, s: 1, a: 160 + Math.random() * 120}, e: 'inout', phi: 90}], 0); }
    gshow(null);
  }
  function layoutTray(show) {
    const n = gdice.length; if (!n) { tray.classList.remove('on'); return; }
    const w = n * (G.size + G.gap) + G.gap * 3, h = G.size + G.gap * 4;
    tray.style.cssText = `width:${w}px;height:${h}px;left:${(G.W - w) / 2}px;top:${(G.H - h) / 2}px`;
    if (show !== false) tray.classList.add('on');
    gdice.forEach((e, i) => { e.home = {x: (G.W - w) / 2 + G.gap * 1.5 + i * (G.size + G.gap), y: (G.H - h) / 2 + G.gap * 2}; if (!e.segs && e.q) put(e, e.home.x, e.home.y, 1, e.q, 0, 0); });
  }
  // The five-of-a-kind gamble: its dice are thrown into a tray in the middle of the table and stop one by one.
  function gshow(g) {
    const key = g ? g.key : null; if (key === gkey) return; gkey = key;
    const t0 = now();
    gdice.splice(0).forEach(e => { e.el.classList.add('fade'); fading.push({e, t0: now()}); setTimeout(() => e.el.remove(), 400); });
    if (!g) { tray.classList.remove('on'); return; }
    g.faces.forEach(f => { const e = {...mk('die gd'), finalFace: f}; dl.appendChild(e.el); gdice.push(e); });
    layoutTray(true);
    gdice.forEach((e, i) => {
      const sx = G.W / 2 + (Math.random() - .5) * G.size * 3, sy = G.H + G.size;
      if (calm()) { put(e, e.home.x, e.home.y, 1, D3.rest(e.finalFace), 0, 0); return; }
      e.tone = Math.random();
      const start = t0 + i * 230, phi = Math.atan2(e.home.y - sy, e.home.x - sx) * 180 / Math.PI, turns = -360 * (2 + (Math.random() * 2 | 0)), q0 = D3.random();
      throwDie(e, {x: sx, y: sy}, e.home, start, {q0, q1: D3.rest(e.finalFace, 0), turns, phi});
      if (start > t0) e.segs.unshift({t0, t1: start, from: {x: sx, y: sy, s: 1.3, q: q0, a: turns}, to: {x: sx, y: sy, s: 1.3, q: q0, a: turns}, e: 'lin'});
    });
  }
  // Glow on the dice you can roll, highlight the dice that scored, mark the blocked lane. Only when nothing is moving.
  function decorate() {
    clearTimeout(decorTimer);
    if (busy()) { decorTimer = setTimeout(decorate, Math.max(30, busyUntil - now() + 20)); return; }
    const s = state, byLane = {};
    for (const e of dice.values()) { if (e.gone) continue; (byLane[e.lane] = byLane[e.lane] || []).push(e); }
    for (const e of dice.values()) {
      if (e.gone) continue;
      const outer = byLane[e.lane].every(o => o.slot <= e.slot) && e.slot > 0, hot = !!(s.pick && s.pick.has(e.lane) && outer);
      e.el.classList.toggle('hot', hot); e.el.classList.toggle('anchor', e.slot === 0);
      const hl = s.hl && s.hl.ids.has(e.id);
      e.el.classList.toggle('hl-good', !!(hl && s.hl.cls === 'hl-good')); e.el.classList.toggle('hl-neutral', !!(hl && s.hl.cls === 'hl-neutral'));
      e.el.classList.toggle('dim', !!(s.hl && s.hl.dim && !hl));
      e.el.setAttribute('aria-label', `${e.face}${hot ? ', tap to roll' : ''}`);
      root.classList.toggle('dragmode', !!(opts.canDrag && opts.canDrag()));
    }
    gdice.forEach(e => { e.el.classList.toggle('hl-good', !!(s.hl && s.hl.gcls === 'hl-good')); e.el.classList.toggle('hl-neutral', !!(s.hl && s.hl.gcls === 'hl-neutral')); });
    lanesEl.querySelectorAll('.lane').forEach(l => l.classList.toggle('blocked', +l.dataset.lane === s.blocked));
    if (R) R.dirty();
  }
  let suppress = false;
  dl.addEventListener('click', ev => { if (suppress) { suppress = false; return; } const el = ev.target.closest('.tdie.hot'); if (!el || busy()) return; const e = [...dice.values()].find(x => x.el === el); if (e && opts.onPick) opts.onPick(e.lane); });

  // Test tables only: drag a glowing die onto a row and it lands there (opts.onDrop decides the roll).
  let drag = null;
  const laneAt = y => Math.max(1, Math.min(6, 6 - Math.floor((y - G.top) / G.laneH)));
  const dropMark = lane => lanesEl.querySelectorAll('.lane').forEach(l => l.classList.toggle('droptgt', +l.dataset.lane === lane));
  dl.addEventListener('pointerdown', ev => {
    if (!opts.onDrop || !(opts.canDrag && opts.canDrag()) || busy()) return;
    const el = ev.target.closest('.tdie.hot'); if (!el) return;
    const e = [...dice.values()].find(x => x.el === el); if (!e) return;
    drag = {e, id: ev.pointerId, sx: ev.clientX, sy: ev.clientY, ox: e.x, oy: e.y, on: false};
  });
  addEventListener('pointermove', ev => {
    if (!drag || ev.pointerId !== drag.id) return;
    const dx = ev.clientX - drag.sx, dy = ev.clientY - drag.sy;
    if (!drag.on) { if (Math.hypot(dx, dy) < 8) return; drag.on = true; drag.e.el.classList.add('lift', 'dragging'); }
    ev.preventDefault();
    const x = Math.max(0, Math.min(G.W - G.size, drag.ox + dx)), y = Math.max(0, Math.min(G.H - G.size, drag.oy + dy));
    put(drag.e, x, y, 1.18, drag.e.q, 0, 0); dropMark(laneAt(y + G.size / 2));
  }, {passive: false});
  const endDrag = ev => {
    if (!drag || ev.pointerId !== drag.id) return;
    const d = drag; drag = null; dropMark(0);
    if (!d.on) return;
    suppress = true; setTimeout(() => { suppress = false; }, 400);
    d.e.el.classList.remove('lift', 'dragging'); d.e.dropped = true;
    const lane = laneAt(d.e.y + G.size / 2);
    opts.onDrop(d.e.lane, lane);
    // If nothing happened (not allowed right now), slide it back home.
    setTimeout(() => { if (!d.e.segs && d.e.dropped) { d.e.dropped = false; const p = slotXY(d.e.lane, d.e.slot); track(d.e, [{t0: now(), t1: now() + 260, to: {x: p.x, y: p.y, s: 1}, e: 'inout'}], 0); } }, 250);
  };
  addEventListener('pointerup', endDrag); addEventListener('pointercancel', endDrag);

  function show(s) {
    if (!G.W) geom();
    const had = dice.size > 0;
    if (!s.dice || !s.dice.length) { if (had) sweep(); }
    else if (s.key !== state.key || !had) {
      if (had) { for (const e of dice.values()) e.el.remove(); dice.clear(); busyUntil = now(); if (R) R.dirty(); }
      const c = colsFor(s.dice); if (c !== cols) { cols = c; geom(); }
      toss(s.dice);
    }
    else {
      const c = colsFor(s.dice); if (c > cols) { cols = c; geom(); }
      const moved = new Set();
      for (const d of s.dice) { const e = dice.get(d.id); if (e && (e.lane !== d.lane || e.slot !== d.slot)) { hop(e, d); moved.add(d.id); } }
      // A die that rolls its own number lands back in the same spot: it still gets thrown and slid back.
      if ((s.moveN || 0) > (state.moveN || 0) && s.lastId != null && !moved.has(s.lastId)) { const e = dice.get(s.lastId), d = s.dice.find(x => x.id === s.lastId); if (e && d) hop(e, d); }
    }
    state = s; if (s.dice) gshow(s.gamble || null); else if (!had) gshow(null);
    decorate();
  }
  const dbg = () => ({raf: !!raf, busyFor: Math.round(busyUntil - now()), dice: dice.size, segs: [...dice.values()].filter(e => e.segs).length, gd: gdice.length, key: state.key});
  return {dbg, show, busy, layout: geom, gl: !!R, destroy() { document.removeEventListener('visibilitychange', onHide); ro.disconnect(); cancelAnimationFrame(raf); raf = null; if (R) R.destroy(); root.innerHTML = ''; root.classList.remove('gl'); }};
};
