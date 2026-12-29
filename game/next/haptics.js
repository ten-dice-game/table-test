/* 10 Dice vibration: very light ticks on the same touchdowns that make the roll sounds, only on the phone that rolled.
   A web page can't set how strong a phone vibrates, only for how long, so a hard landing is a slightly longer tick than a soft one.
   iPhones have no vibration for web pages. The one thing there is the tick of an on/off switch, always the same strength, and some
   iOS versions only allow it when a finger touches the switch itself. We try it for the harder landings; where it isn't allowed, nothing happens. */
window.TDBuzz = (() => {
  const MIN_MS = 5, MAX_MS = 15, FAINT = 0.12, GAP = 28; // shortest and longest tick, the softest landing that still ticks, and the pause between ticks
  const APPLE_FROM = 0.4, APPLE_GAP = 60;
  const android = typeof navigator.vibrate === 'function' && matchMedia('(pointer: coarse)').matches;
  const apple = !navigator.vibrate && 'switch' in HTMLInputElement.prototype && navigator.maxTouchPoints > 0;
  let on = true, armed = 0, hits = [], waiting = false, timers = [], label = null;
  try { on = localStorage.getItem('td-buzz') !== 'off'; } catch (e) {}
  const now = () => performance.now();

  // Ten dice make about 40 touchdowns in a second. Ones that fall together become one tick, as strong as the strongest.
  function ticks(list, gap, faint) {
    const out = [];
    for (const h of list.filter(h => h.s >= faint).sort((a, b) => a.t - b.t)) {
      const ms = Math.round(MIN_MS + (MAX_MS - MIN_MS) * Math.min(1, h.s)), last = out[out.length - 1];
      if (last && h.t < last.t + last.ms + gap) { if (ms > last.ms) last.ms = ms; } else out.push({ t: h.t, ms });
    }
    return out;
  }
  // [wait, tick, wait, tick…] counted from t0. The browser wants a vibration first, so it starts with one of 0 ms.
  function pattern(list, t0) {
    const p = [0]; let end = t0;
    for (const k of ticks(list, GAP, FAINT)) { p.push(Math.max(0, Math.round(k.t - end)), k.ms); end = Math.max(end, k.t) + k.ms; }
    return p.slice(0, 99);
  }
  function tap() {
    if (!label) {
      label = document.createElement('label'); label.setAttribute('aria-hidden', 'true'); label.style.cssText = 'position:fixed;left:-99px;top:0;width:1px;height:1px;opacity:0;pointer-events:none';
      const i = document.createElement('input'); i.type = 'checkbox'; i.setAttribute('switch', ''); i.tabIndex = -1; label.append(i);
      label.addEventListener('click', ev => ev.stopPropagation()); document.body.append(label);
    }
    label.click();
  }
  function play() {
    waiting = false; const t = now(); hits = hits.filter(h => h.t >= t - 5); if (!hits.length) return;
    if (android) { try { navigator.vibrate(pattern(hits, t)); } catch (e) {} }
    else if (apple) { timers.forEach(clearTimeout); timers = ticks(hits, APPLE_GAP, APPLE_FROM).map(k => setTimeout(tap, k.t - t)); }
  }
  return {
    can: android || apple, isOn: () => on,
    // The person holding this phone just rolled, so the dice that start moving now are theirs.
    arm() { armed = now() + 1500; hits = []; },
    // One touchdown, at a moment on the page's own clock (performance.now). All the touchdowns of a throw are handed to the phone together.
    hit(strength, at = now()) {
      if (!on || !(android || apple) || now() > armed) return;
      hits.push({ s: strength, t: at }); if (!waiting) { waiting = true; queueMicrotask(play); }
    },
    setOn(v) { on = !!v; try { localStorage.setItem('td-buzz', on ? 'on' : 'off'); } catch (e) {} if (!on) { hits = []; timers.forEach(clearTimeout); if (android) navigator.vibrate(0); } },
    pattern // used by the tests
  };
})();
