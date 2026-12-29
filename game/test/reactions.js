// Live emoji reactions. They float up over the table on every screen that has it open, and nothing on them can be tapped.
// Nothing is kept: each screen has one small spot in the database that its next tap writes over.

/* ---------- easy to change ---------- */
export const SHOW_NAMES = true;      // the sender's name under each floating emoji
export const WATCHERS_CAN_SEND = true; // false: only people with a seat get the button (a TV never does)
// Saved by position, so only add to the end (up to 10).
export const EMOJI = [['🎉', 'Excited'], ['🔥', 'Fire'], ['😂', 'Laughing'], ['👏', 'Applause'], ['😱', 'Shocked'], ['😡', 'Angry'], ['😭', 'Crying'], ['💀', 'Dead']];

const RISE_MS = 3400, SEND_MS = 300, BATCH = 8, STALE_MS = 6000, MAX_UP = 48; // MAX_UP: most emoji in the air at once
export const ICON = '<svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M8 14.2a4.6 4.6 0 0 0 8 0"/><path d="M9 9.4v.2M15 9.4v.2" stroke-width="2.8"/></svg>';

// send(digits): hands a few taps to the database. changed(): the picker opened or closed. name(): who this screen is.
export function reactions({ send, changed, name, now, mine }) {
  const layer = document.createElement('div'); layer.id = 'rxfloat'; layer.setAttribute('aria-hidden', 'true');
  const pick = document.createElement('div'); pick.id = 'rxpick'; pick.hidden = true; pick.setAttribute('role', 'group'); pick.setAttribute('aria-label', 'Send a reaction');
  pick.innerHTML = EMOJI.map(([e, l], i) => `<button type="button" data-rx="${i}" aria-label="${l}" title="${l}">${e}</button>`).join('');
  document.body.append(layer, pick);
  const button = () => document.querySelector('.rxbtn');
  let queue = '', timer = null, seen = null, lastX = 0;

  function toggle(on = pick.hidden) {
    if (on === !pick.hidden) return; pick.hidden = !on;
    if (on) place(); changed();
  }
  // Under the button, kept on the screen.
  function place() {
    const b = button(); if (!b) return toggle(false);
    const r = b.getBoundingClientRect(), w = pick.offsetWidth, h = pick.offsetHeight, below = r.bottom + 8;
    pick.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.right - w)) + 'px';
    pick.style.top = (below + h > innerHeight - 8 ? Math.max(8, r.top - h - 8) : below) + 'px';
  }
  addEventListener('resize', () => { if (!pick.hidden) place(); });
  addEventListener('scroll', () => { if (!pick.hidden) place(); }, { passive: true });
  // A tap anywhere else closes the picker, and still does what it was meant to do.
  document.addEventListener('pointerdown', ev => { if (!pick.hidden && !ev.target.closest('#rxpick,.rxbtn')) toggle(false); }, true);
  document.addEventListener('keydown', ev => { if (ev.key === 'Escape' && !pick.hidden) { ev.preventDefault(); ev.stopPropagation(); toggle(false); } }, true);
  pick.addEventListener('click', ev => {
    const b = ev.target.closest('[data-rx]'); if (!b) return; b.blur(); // so Space still rolls the dice afterwards
    b.animate([{ transform: 'scale(.8)' }, { transform: 'scale(1.18)' }, { transform: 'none' }], 220);
    float(+b.dataset.rx, name());
    if (queue.length < BATCH) queue += b.dataset.rx;
    if (!timer) flush();
  });
  // The first tap goes straight out; quick taps after it travel together.
  function flush() {
    timer = null; if (!queue) return;
    const q = queue; queue = ''; send(q); timer = setTimeout(flush, SEND_MS);
  }

  function float(i, who) {
    const e = EMOJI[i]; if (!e || document.hidden || layer.childElementCount >= MAX_UP) return;
    const area = (document.querySelector('.tablewrap') || document.getElementById('app')).getBoundingClientRect();
    const el = document.createElement('div'); el.className = 'rx'; el.innerHTML = `<span>${e[0]}</span>`;
    if (SHOW_NAMES && who) { const n = document.createElement('small'); n.textContent = who; el.append(n); }
    // Along the right side of the table, away from the previous one.
    let x; do x = Math.random(); while (Math.abs(x - lastX) < .2); lastX = x;
    layer.append(el);
    const half = el.offsetWidth / 2, right = Math.min(innerWidth, area.right) - 6 - half, left = Math.max(half + 6, right - Math.min(230, area.width * .38));
    el.style.left = left + (right - left) * x + 'px';
    const up = Math.min(innerHeight * .62, 560) * (.85 + Math.random() * .3), sway = 12 + Math.random() * 12, dir = Math.random() < .5 ? -1 : 1;
    // Run from here rather than app.css, where Reduce Motion cuts every animation to nothing. There they rise a little, without swaying.
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, at = (y, s, k, o, offset) => ({ transform: `translate(calc(-50% + ${calm ? 0 : dir * s * sway}px),${-(calm ? y * .35 : y) * up}px) scale(${calm ? 1 : k})`, opacity: o, offset });
    const a = el.animate([at(0, 0, .5, 0, 0), at(.1, .6, 1.12, 1, .1), at(.35, -1, 1, 1, .35), at(.65, 1, 1, .9, .65), at(1, -.4, .95, 0, 1)], { duration: RISE_MS * (.9 + Math.random() * .25), easing: 'linear' });
    a.onfinish = a.oncancel = () => el.remove();
  }

  return {
    toggle, isOpen: () => !pick.hidden,
    // Every update to a table's reactions. The first one is what was there before we came, so it isn't shown.
    got(all) {
      const old = seen; seen = {};
      for (const [u, tabs] of Object.entries(all || {})) for (const [tab, r] of Object.entries(tabs || {})) {
        const k = u + '/' + tab; seen[k] = r.s;
        if (!old || old[k] === r.s || tab === mine() || Math.abs(now() - r.at) > STALE_MS) continue;
        [...String(r.e)].forEach((d, i) => setTimeout(() => float(+d, r.n), i * 90));
      }
    },
    reset() { seen = null; queue = ''; clearTimeout(timer); timer = null; toggle(false); layer.replaceChildren(); }
  };
}
