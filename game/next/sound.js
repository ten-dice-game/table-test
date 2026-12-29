/* 10 Dice sounds, all made in the browser (no audio files):
   dice clacking on the felt, a soft chime when your turn starts, and a heartbeat for a close final round.
   Phones only allow sound after the first tap, so the audio engine wakes up on the first touch or click.
   iPhones add two more hurdles: the silent switch, and an engine that stops after a call or a trip to another app. See wake(). */
window.TDSound = (() => {
  let ctx = null, master = null, on = true;
  let heartBus = null, heartOn = false, bpm = 66, nextBeat = 0, timer = null;
  try { on = localStorage.getItem('td-sound') !== 'off'; } catch (e) {}

  // Sound on: play through the silent switch, like a video. Sound off: leave other apps' music alone.
  // Only set when it changes: setting it again can make an iPhone restart its sound.
  function session() { try { const a = navigator.audioSession, want = on ? 'playback' : 'ambient'; if (a && a.type !== want) a.type = want; } catch (e) {} }
  session();
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1);
  let away = false, dead = false, frozen = false, made = 0, builds = 0; // away: the page was hidden since the engine was built. dead: the engine isn't really playing.
  function drop() { const c = ctx; ctx = null; heartOn = false; clearInterval(timer); timer = null; if (c) { c.onstatechange = null; try { c.close().catch(() => {}); } catch (e) {} } }
  function wav(n, f) { // a tiny sound file, made here
    const b = new Uint8Array(44 + n * 2), v = new DataView(b.buffer), str = (o, t) => { for (let i = 0; i < t.length; i++) b[o + i] = t.charCodeAt(i); };
    str(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 22050, true); v.setUint32(28, 44100, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, f(i / 22050) * 32767, true);
    let t = ''; for (let i = 0; i < b.length; i += 4096) t += String.fromCharCode(...b.subarray(i, i + 4096)); return 'data:audio/wav;base64,' + btoa(t);
  }
  // Runs on every tap. An iPhone's engine often comes back from another app, a call or the lock screen stopped for good, or claims
  // to run in silence. Waking it isn't reliable, so the first real tap after that builds a new one.
  function wake(ev) {
    session();
    const real = ev.type !== 'pointerdown' || ev.pointerType === 'mouse'; // iPhones don't count the start of a touch as a tap
    if (real && ctx && (ctx.state === 'closed' || dead || (ios && (away || (ctx.state !== 'running' && performance.now() - made > 1000))))) drop();
    if (!real && !ctx) return;
    const fresh = !ctx, c = ensure(); if (!c || !real) return;
    if (fresh || !c.unlocked) { c.unlocked = true; const s = c.createBufferSource(); s.buffer = c.createBuffer(1, 1, c.sampleRate); s.connect(c.destination); s.start(0); } // iPhones open up once something has played from a tap
    if (!c.checking) { // is its clock really moving?
      c.checking = true; const at = c.currentTime;
      setTimeout(() => { c.checking = false; if (c === ctx && document.visibilityState === 'visible') dead = c.state !== 'running' || c.currentTime === at; }, 700);
    }
  }
  // While a sound engine is open, an iPhone treats the game like a music app: it shows up in the phone's audio controls, and pausing
  // it there, or switching silent mode, can stop the engine for a moment or leave it running late. The clocks tell: if the engine's
  // clock falls behind the page's, the next tap builds a new engine.
  let last = null;
  function watch(c) { if (ios) { let ran = false; c.onstatechange = () => { if (c !== ctx) return; if (c.state !== 'running') { if (ran) dead = true; } else ran = true; }; } }
  if (ios) {
    setInterval(() => {
      if (!ctx || document.visibilityState !== 'visible' || performance.now() - made < 1500) { last = null; frozen = false; return; }
      const n = {c: ctx, t: performance.now(), at: ctx.currentTime}, l = last; last = n; if (!l || l.c !== ctx) return;
      const lost = (n.t - l.t) / 1000 - (n.at - l.at); frozen = n.at === l.at; if (lost > 0.25) dead = true;
    }, 500);
    // The phone's own pause and play buttons don't mute the game; the speaker button does. They only ask for a fresh engine.
    for (const a of ['play', 'pause', 'stop']) try { navigator.mediaSession.setActionHandler(a, () => { dead = true; }); } catch (e) {}
  }
  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
      ctx = new AC(); made = performance.now(); away = dead = frozen = false; last = null; builds++; watch(ctx); master = ctx.createGain(); master.gain.value = on ? 1 : 0; master.connect(ctx.destination);
    }
    if (ctx.state !== 'running') ctx.resume().catch(() => {}); // 'suspended', or 'interrupted' on iPhones
    return ctx;
  }
  ['pointerdown', 'touchend', 'click', 'keydown'].forEach(ev => addEventListener(ev, wake, {passive: true, capture: true}));
  // Stopping when the page is hidden keeps an iPhone from listing the game in the lock screen's audio controls.
  const back = () => { if (document.visibilityState !== 'visible') { away = true; if (ios && ctx && ctx.state === 'running') ctx.suspend().catch(() => {}); return; } if (ctx) ensure(); };
  document.addEventListener('visibilitychange', back); addEventListener('pageshow', back);
  // A sound that can't play now is only worth playing if the engine wakes within a moment. Later it would be out of place.
  function soon(ms, fn) { const t = performance.now(), c = ctx; c.resume().then(() => { const gone = performance.now() - t; if (gone < ms && c === ctx && c.state === 'running') fn(gone); }, () => {}); }
  const ready = () => ctx && ctx.state === 'running' && !frozen && on; // a stopped clock saves sounds up and plays them all at once later

  // One die touching down on a padded felt mat: a soft, cushioned "puff-thump".
  // No sharp click and no ring: the attack is rounded off over a few milliseconds, the highs are filtered away,
  // and the body is a low, quick thump. Harder hits are a bit fuller.
  // A throw is about 40 of these, too many to build from scratch on a phone without the sound falling behind,
  // so a few are made once and replayed at slightly different pitches.
  const LEVELS = [0.1, 0.25, 0.5, 0.8, 1];
  let hits = null;
  function makeHits(rate) {
    return LEVELS.map(strength => {
      const len = 0.05 + 0.04 * strength, atk = 0.004 + 0.003 * (1 - strength), v = 0.42 * Math.pow(strength, 1.2), n = Math.ceil((len + 0.04) * rate);
      const out = new Float32Array(n), env = (t, peak, a, end) => (t < a ? peak * Math.pow(1e-4 / peak, 1 - t / a) : t < end ? peak * Math.pow(1e-4 / peak, (t - a) / (end - a)) : 0);
      const k = 1 - Math.exp(-2 * Math.PI * (380 + 420 * strength) / rate); let l = [0, 0, 0, 0], p = 0;
      for (let i = 0; i < n; i++) {
        const t = i / rate; let x = Math.random() * 2 - 1; for (let q = 0; q < 4; q++) x = l[q] += (x - l[q]) * k; // the cushioned contact
        p += 2 * Math.PI * 200 * Math.pow(0.6, Math.min(1, t / len)) / rate; // the low body of the thump
        out[i] = x * 1.6 * env(t, v, atk, len) + Math.sin(p) * env(t, v * 0.55, atk + 0.002, len + 0.01) + (strength > 0.5 ? Math.sin(2 * Math.PI * 620 * t) * env(t, v * 0.07, atk, 0.03) : 0); // plus a faint "tock" on harder hits
      }
      return out;
    });
  }
  // Wireless headphones and some phones play sound late. Landings are known ahead of time, so they are sent that much early.
  const late = () => Math.min(0.35, Math.max(0, ctx.outputLatency || 0));
  function hit(strength = 1, tone = 0.5, at = 0) {
    if (!on || !ctx || strength <= 0 || document.hidden) return; // nobody is watching the dice
    if (frozen) return;
    if (ctx.state !== 'running') { // waking up: play the ones that are still to come
      soon(3000, gone => { const left = at - gone / 1000; if (left >= 0) hit(strength, tone, left); }); return;
    }
    if (!hits || hits.rate !== ctx.sampleRate) { hits = makeHits(ctx.sampleRate).map(d => { const b = ctx.createBuffer(1, d.length, ctx.sampleRate); b.getChannelData(0).set(d); return b; }); hits.rate = ctx.sampleRate; }
    strength = Math.min(1, strength); const n = LEVELS.findIndex(l => l >= strength - 0.001), src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = hits[n]; src.playbackRate.value = 0.85 + tone * 0.35; g.gain.value = Math.pow(strength / LEVELS[n], 1.2);
    src.connect(g).connect(master); src.start(ctx.currentTime + Math.max(0, at - late()) + Math.random() * 0.004);
  }
  // For the small dice (opening roll, roll-offs): a drop and a couple of fading bounces.
  function land(strength = 1, at = 0) { const tone = Math.random(); [[0, 1], [0.16, 0.42], [0.26, 0.18], [0.32, 0.07]].forEach(([d, s]) => hit(strength * s, tone, at + d)); }
  const clack = hit;

  // Your turn: a quiet two-note chime.
  function ding(still) {
    if (!ready()) { if (on && ctx) soon(1000, () => { if (ready() && (typeof still !== 'function' || still())) ding(); }); return; }
    const t = ctx.currentTime + 0.02;
    [[1318.5, 0], [1975.5, 0.11]].forEach(([f, d]) => {
      const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t + d); g.gain.exponentialRampToValueAtTime(0.11, t + d + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 1.1);
      o.connect(g).connect(master); o.start(t + d); o.stop(t + d + 1.2);
    });
  }

  // Heartbeat: "lub-dub" thumps, faded in and out on their own volume control.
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
    if (!ctx || ctx.state !== 'running') return;
    if (nextBeat < ctx.currentTime) nextBeat = ctx.currentTime + 0.05; // after a sleep, carry on from now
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
      const O = window.OfflineAudioContext || window.webkitOfflineAudioContext; if (!O) return;
      const c = new O(1, 1, 44100); // decoding here keeps the real engine from starting before the first tap, which can leave an iPhone silent
      return new Promise((ok, no) => { const p = c.decodeAudioData(ab, ok, no); if (p && p.then) p.then(ok, no); });
    }).then(buf => { if (buf) clips[name] = buf; else delete clips[name]; }).catch(() => { delete clips[name]; });
  }
  function clip(name, vol = 1) {
    const buf = clips[name]; if (!ready() || !buf || typeof buf === 'string') return false;
    const src = ctx.createBufferSource(), g = ctx.createGain(); src.buffer = buf; g.gain.value = vol;
    src.connect(g).connect(master); src.start(ctx.currentTime + 0.05); return true;
  }

  // One setting for the whole game, kept on this device. Every speaker button shows it: 'td-sound' fires whenever it changes.
  function setOn(v) { try { localStorage.setItem('td-sound', v ? 'on' : 'off'); } catch (e) {} apply(v); }
  function apply(v) {
    on = !!v;
    if (on) drop(); // off and on again always starts a new engine, so there's a way out if the sound is stuck
    session(); if (ensure()) master.gain.setTargetAtTime(on ? 1 : 0, ctx.currentTime, 0.05);
    if (!on && heartOn) heart(false);
    dispatchEvent(new Event('td-sound'));
  }
  // Changed in another tab: follow it. Checked again on coming back, since a sleeping page can miss the message.
  function follow() { let v = on; try { const s = localStorage.getItem('td-sound'); if (s) v = s !== 'off'; } catch (e) {} if (v !== on) apply(v); }
  addEventListener('storage', ev => { if (ev.key === 'td-sound') follow(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') follow(); }); addEventListener('pageshow', follow);
  // For the "Sound check" on the test version: what the engine says about itself, and the same chime played as media.
  function report() { return {engine: ctx ? ctx.state : 'not started', clock: ctx ? ctx.currentTime : 0, moving: !dead, delay: ctx ? Math.round((ctx.outputLatency || ctx.baseLatency || 0) * 1000) : 0, builds, mode: navigator.audioSession ? navigator.audioSession.type : 'not offered', on}; }
  function mediaDing() { return new Audio(wav(17640, t => (0.25 * Math.sin(2 * Math.PI * 660 * t) + 0.2 * Math.sin(2 * Math.PI * 990 * t)) * Math.exp(-4 * t))).play(); }
  return {report, mediaDing, hit, land, clack, ding, heart, load, clip, setOn, isOn: () => on, heartOn: () => heartOn};
})();
