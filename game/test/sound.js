/* 10 Dice sounds, all made in the browser (no audio files):
   dice clacking on the felt, a soft chime when your turn starts, and a heartbeat for a close final round.
   Phones only allow sound after the first tap, so the audio engine wakes up on the first touch or click. */
window.TDSound = (() => {
  let ctx = null, master = null, noise = null, on = true;
  try { on = localStorage.getItem('td-sound') !== 'off'; } catch (e) {}

  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
      ctx = new AC(); master = ctx.createGain(); master.gain.value = on ? 1 : 0; master.connect(ctx.destination);
      noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.3), ctx.sampleRate);
      const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }
  ['pointerdown', 'touchend', 'keydown'].forEach(ev => addEventListener(ev, ensure, {passive: true, capture: true}));
  const ready = () => ctx && ctx.state === 'running' && on;

  // One die touching down on a padded felt mat: a soft, cushioned "puff-thump".
  // No sharp click and no ring: the attack is rounded off over a few milliseconds, the highs are filtered away,
  // and the body is a low, quick thump. Each die has a slightly different pitch (tone); harder hits are a bit fuller.
  function hit(strength = 1, tone = 0.5, at = 0) {
    if (!ready() || strength <= 0) return;
    const t = ctx.currentTime + at + Math.random() * 0.004, v = 0.42 * Math.pow(Math.min(1, strength), 1.2);
    const atk = 0.004 + 0.003 * (1 - strength), len = 0.05 + 0.04 * strength;
    // the cushioned contact: noise through two gentle low-pass filters
    const src = ctx.createBufferSource(); src.buffer = noise; src.playbackRate.value = 0.7 + Math.random() * 0.3;
    const lp1 = ctx.createBiquadFilter(), lp2 = ctx.createBiquadFilter(); lp1.type = lp2.type = 'lowpass';
    lp1.frequency.value = lp2.frequency.value = 380 + 420 * strength; lp1.Q.value = lp2.Q.value = 0.5;
    const g1 = ctx.createGain(); g1.gain.setValueAtTime(0.0001, t); g1.gain.exponentialRampToValueAtTime(v, t + atk); g1.gain.exponentialRampToValueAtTime(0.0001, t + len);
    src.connect(lp1).connect(lp2).connect(g1).connect(master); src.start(t, Math.random() * 0.2, len + 0.02);
    // the low body of the thump
    const o = ctx.createOscillator(); o.type = 'sine'; const f = 165 + tone * 70;
    o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 0.6, t + len);
    const g2 = ctx.createGain(); g2.gain.setValueAtTime(0.0001, t); g2.gain.exponentialRampToValueAtTime(v * 0.55, t + atk + 0.002); g2.gain.exponentialRampToValueAtTime(0.0001, t + len + 0.01);
    o.connect(g2).connect(master); o.start(t); o.stop(t + len + 0.03);
    // a faint, muffled "tock" of the die itself, only on the harder hits
    if (strength > 0.5) {
      const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = 520 + tone * 200;
      const g3 = ctx.createGain(); g3.gain.setValueAtTime(0.0001, t); g3.gain.exponentialRampToValueAtTime(v * 0.07, t + atk); g3.gain.exponentialRampToValueAtTime(0.0001, t + 0.03);
      o2.connect(g3).connect(master); o2.start(t); o2.stop(t + 0.04);
    }
  }
  // For the small dice (opening roll, roll-offs): a drop and a couple of fading bounces.
  function land(strength = 1) { const tone = Math.random(); [[0, 1], [0.16, 0.42], [0.26, 0.18], [0.32, 0.07]].forEach(([d, s]) => hit(strength * s, tone, d)); }
  const clack = hit;

  // Your turn: a quiet two-note chime.
  function ding() {
    if (!ready()) return;
    const t = ctx.currentTime + 0.02;
    [[1318.5, 0], [1975.5, 0.11]].forEach(([f, d]) => {
      const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t + d); g.gain.exponentialRampToValueAtTime(0.11, t + d + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 1.1);
      o.connect(g).connect(master); o.start(t + d); o.stop(t + d + 1.2);
    });
  }

  // Heartbeat: "lub-dub" thumps, faded in and out on their own volume control.
  let heartBus = null, heartOn = false, bpm = 66, nextBeat = 0, timer = null;
  // A soft, rounded thump: slow attack, low tone, no click. Meant to sit under everything else.
  function thump(t, v) {
    const o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain(), g2 = ctx.createGain(), lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 240; lp.Q.value = 0.5;
    o.frequency.setValueAtTime(78, t); o.frequency.exponentialRampToValueAtTime(46, t + 0.22);
    o2.frequency.setValueAtTime(150, t); o2.frequency.exponentialRampToValueAtTime(92, t + 0.18); // a hint, so small speakers carry a little
    g2.gain.value = 0.3;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.045); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
    o.connect(lp); o2.connect(g2).connect(lp); lp.connect(g).connect(heartBus); o.start(t); o2.start(t); o.stop(t + 0.36); o2.stop(t + 0.36);
  }
  function schedule() {
    if (!ctx) return;
    while (nextBeat < ctx.currentTime + 0.4) { thump(nextBeat, 0.2); thump(nextBeat + 0.29, 0.12); nextBeat += 60 / bpm; }
  }
  function heart(want, rate = 66) {
    bpm = rate;
    if (want && !heartOn) {
      if (!ensure() || !on) return;
      heartOn = true; heartBus = ctx.createGain(); heartBus.connect(master);
      const t = ctx.currentTime; heartBus.gain.setValueAtTime(0.0001, t); heartBus.gain.exponentialRampToValueAtTime(0.7, t + 6); // a slow fade in
      nextBeat = t + 0.1; schedule(); if (timer) clearInterval(timer); timer = setInterval(schedule, 120);
    } else if (!want && heartOn) {
      heartOn = false; const bus = heartBus, t = ctx.currentTime;
      bus.gain.cancelScheduledValues(t); bus.gain.setValueAtTime(Math.max(bus.gain.value, 0.0001), t); bus.gain.exponentialRampToValueAtTime(0.0001, t + 3.5); // fade out
      setTimeout(() => { if (!heartOn) { clearInterval(timer); timer = null; } bus.disconnect(); }, 3700);
    }
  }

  // Recorded clips from the group's private pack: loaded once, played through the same volume and mute as everything else.
  const clips = {};
  function load(name, url) {
    if (clips[name]) return; clips[name] = 'loading';
    fetch(url).then(r => r.arrayBuffer()).then(ab => {
      const c = ensure(); if (!c) return;
      return new Promise((ok, no) => { const p = c.decodeAudioData(ab, ok, no); if (p && p.then) p.then(ok, no); });
    }).then(buf => { if (buf) clips[name] = buf; else delete clips[name]; }).catch(() => { delete clips[name]; });
  }
  function clip(name, vol = 1) {
    const buf = clips[name]; if (!ready() || !buf || typeof buf === 'string') return false;
    const src = ctx.createBufferSource(), g = ctx.createGain(); src.buffer = buf; g.gain.value = vol;
    src.connect(g).connect(master); src.start(ctx.currentTime + 0.05); return true;
  }

  function setOn(v) {
    on = !!v; try { localStorage.setItem('td-sound', on ? 'on' : 'off'); } catch (e) {}
    if (ensure()) master.gain.setTargetAtTime(on ? 1 : 0, ctx.currentTime, 0.05);
    if (!on && heartOn) heart(false);
  }
  return {hit, land, clack, ding, heart, load, clip, setOn, isOn: () => on, heartOn: () => heartOn};
})();
