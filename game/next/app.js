import {connect, env} from './net.js?v=1.1.9';
import * as alerts from './alerts.js?v=1.1.9';
import {reactions, ICON as RX_ICON, WATCHERS_CAN_SEND} from './reactions.js?v=1.1.9';
{
const T = window.TD, $ = id => document.getElementById(id), app = $('app'), whoEl = $('who'), fx = $('fx');
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const iso = () => T.now(), clock = () => (net ? net.now() : Date.now());
const wait = ms => new Promise(r => setTimeout(r, ms));
const rid = (n, abc = 'abcdefghjkmnpqrstuvwxyz23456789') => Array.from({length: n}, () => abc[Math.floor(Math.random() * abc.length)]).join('');
const store = {get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }};
const PIPS = {1: [[20, 20]], 2: [[12, 12], [28, 28]], 3: [[12, 12], [20, 20], [28, 28]], 4: [[12, 12], [28, 12], [12, 28], [28, 28]], 5: [[12, 12], [28, 12], [20, 20], [12, 28], [28, 28]], 6: [[12, 11], [28, 11], [12, 20], [28, 20], [12, 29], [28, 29]]};
// The group's own names, artwork and clips for Original tables. Private, so they come from the database, never from this public code.
let PACK = null;
const ABBR = new Proxy({}, {get: (_, k) => (PACK && PACK.abbr[k]) || T.SKINS.generic[k]});
const PLAIN = {...T.SKINS.original};
function usePack(p) { if (!p || !p.names || !p.abbr) return; PACK = p; T.setNames(p.names); }
function dropPack() { if (!PACK) return; PACK = null; T.setNames(PLAIN); }
const SIM = {fill: 40, pentagon: 27, f93: 32.4, twin: .4, bushed: .3};
const NM = g => T.names(g || G);
const FORCE = [];
T.setRnd(() => { if (FORCE.length) return FORCE.shift(); const a = new Uint32Array(1); crypto.getRandomValues(a); return (a[0] % 6) + 1; });
let TEST = false;
const abbr = (g, k) => ((g || G) && (g || G).skin === 'generic' ? NM(g)[k] : ABBR[k]) || '';
const skinOf = g => (g && g.skin === 'generic' ? 'generic' : 'original');
// Original tables have their own call for the top possible leftovers score, 23 (extras 6 6 6 5).
const CHALK = () => (PACK && PACK.top) || '', chalky = (g, t) => !!CHALK() && !!t && t.result === 'fill' && Number(t.score) === 23 && skinOf(g) === 'original';
const tname = (g, t) => (chalky(g, t) ? PACK.topAbbr : abbr(g, t.result));
const PERM = 'That couldn’t be saved. Someone else may have moved first, or it isn’t yours to change. What you see now is the latest.';

let net = null, uid = null, dev = null, canAdmin = false, isOwner = false, adminIds = [], friends = {}, ready = false, offline = '', gate = '', tvUser = false;
let ident = null, member = null, people = {}, oldPlayers = {}, links = {}, present = {}, tbl = null, awaySince = 0, ask = null, inviteKey = '';
let profiles = [], openGames = [], done = [], tabletop = [], games = [], gamesLoaded = false;
let gid = null, G = null, seatDocs = [], rollDocs = [], tUnsubs = [], pendAll = {}, pendR = 0, rollsSeen = false;
let err = '', msg = '', busy = '', view = 'home', gflow = null, couchOpen = false, resolving = '';
let boardOpen = store.get('td-board') === '1', hubSeats = {}, hubUnsubs = {}, offOpen = null, adminSel = {rules: 'all', excluded: false}, openDetails = new Set();

/* ---------- dice drawing + tumble animation ---------- */
const face = n => `<rect x="2" y="2" width="36" height="36" rx="8"/>${n ? PIPS[n].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.6"/>`).join('') : ''}`;
// Roll animations keyed by die, so a re-render mid-roll picks up where it left off instead of restarting.
const tumbles = new Map(), ROLL_MS = 950;
function tumbleFor(k, ms = ROLL_MS) { if (window.TDSound) TDSound.land(0.8, (ms * 0.6 + Math.random() * 60) / 1000); tumbles.set(k, {start: Date.now(), end: Date.now() + ms, phi: Math.random() * 360 | 0, a0: -360 * (2 + (Math.random() * 2 | 0)), dx: (Math.random() - .5) * 30 | 0}); }
function die(n, cls = '') { return `<svg class="die ${cls}" viewBox="0 0 40 40" aria-hidden="true">${face(n)}</svg>`; }
// A real cube that rolls and lands on n.
function die3(n, tk) {
  const t = tk && tumbles.get(tk), on = !!(t && Date.now() < t.end);
  if (t && !on) tumbles.delete(tk);
  return `<span class="die die3${on ? ' rolling' : ''}" data-k="${tk || ''}-${n}" role="img" aria-label="${n}" style="--o:${Dice3D.ORIENT[n]};--phi:${on ? t.phi : 0}deg;--a0:${on ? t.a0 : 0}deg;--dx:${on ? t.dx : 0}${on ? `;--dl:-${Date.now() - t.start}ms` : ''}"><span class="cube">${Dice3D.faces()}</span></span>`;
}

/* ---------- splash messages ---------- */
// Newest message wins: a new splash replaces whatever is showing, so nothing ever arrives late.
let splashToken = 0;
function splash(title, sub = '', em = '', delay = 0, dice = null) {
  const token = ++splashToken;
  setTimeout(() => {
    if (token !== splashToken) return;
    const el = document.createElement('div'); el.className = 'splash';
    el.innerHTML = `<b>${esc(title)}</b>${dice ? `<div class="gdice">${dice.map(n => die(n)).join('')}</div>` : ''}${sub ? `<span>${esc(sub)}</span>` : ''}${em !== '' ? `<em>${esc(em)}</em>` : ''}`;
    fx.replaceChildren(el);
    setTimeout(() => { if (el.parentNode) el.remove(); }, 2300);
  }, delay);
}
const fxDone = new Set();
// Coming back after the page was hidden or the signal was lost: show where the game is now, without replaying what was missed.
let quietUntil = 0, hides = 0, hidAt = 0, offAt = 0;
const quiet = () => Date.now() < quietUntil;
document.addEventListener('visibilitychange', () => { if (document.hidden) { hides++; hidAt = Date.now(); } else if (hidAt && Date.now() - hidAt > 4000) quietUntil = Date.now() + 4000; });
function lineChanged(up) { const t = Date.now(); if (!up) offAt = offAt || t; else { if (quiet() || (offAt && t - offAt > 4000)) quietUntil = t + 2500; offAt = 0; } }
function whenSeen(fn) { const h = hides; if (!document.hidden && !quiet()) whenIdle(() => { if (h === hides) fn(); }); }
function whenIdle(fn, n = 0) { setTimeout(() => { if (n < 80 && dt && dt.busy()) whenIdle(fn, n + 1); else fn(); }, n ? 120 : 60); }
// The −24 run: Original tables play the private pack's artwork, Generic tables a quieter gold sweep.
function twinFx(g) {
  const el = document.createElement('div'), orig = skinOf(g) === 'original' && !!(PACK && PACK.runArt);
  el.className = 'twinfx ' + (orig ? 'orig' : 'gen'); el.setAttribute('aria-hidden', 'true');
  el.innerHTML = orig ? PACK.runArt : '<div class="sweep"></div>';
  document.body.appendChild(el); setTimeout(() => el.remove(), 3400);
}
// A cloud of chalk dust puffs up from the bottom of the screen, hangs, then drifts away.
function chalkFx() {
  const cv = document.createElement('canvas'), x = cv.getContext('2d'); if (!x) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1), W = innerWidth, H = innerHeight, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  cv.className = 'chalkfx'; cv.setAttribute('aria-hidden', 'true'); cv.width = W * dpr; cv.height = H * dpr; x.scale(dpr, dpr);
  const puff = document.createElement('canvas'); puff.width = puff.height = 64; const px = puff.getContext('2d'), gr = px.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,252,.9)'); gr.addColorStop(.45, 'rgba(246,246,240,.45)'); gr.addColorStop(1, 'rgba(240,240,232,0)'); px.fillStyle = gr; px.fillRect(0, 0, 64, 64);
  const R = Math.random, P = [], n = calm ? 50 : (W < 700 ? 150 : 230), bursts = Array.from({length: 4}, (_, i) => W * (.14 + .24 * i + (R() - .5) * .1));
  for (let i = 0; i < n; i++) {
    const fine = R() < .35, bx = bursts[i % 4] + (R() - .5) * W * .22, up = H * (.55 + R() * .55);
    P.push({x: bx, y: H + 10 + R() * 30, vx: (R() - .5) * W * .25, vy: -up * (fine ? 1.25 : 1), r0: fine ? 2 + R() * 3 : 14 + R() * 22, grow: fine ? 6 : 70 + R() * 90,
      a: fine ? .75 : .2 + R() * .22, t0: R() * .45, life: 1.5 + R() * 1.1, sway: R() * 6.28});
  }
  document.body.appendChild(cv);
  const start = performance.now();
  (function frame(now) {
    const t = (now - start) / 1000; x.clearRect(0, 0, W, H);
    const haze = Math.max(0, Math.min(1, t / .4) * (1 - Math.max(0, t - 1.2) / 1.6)); // a faint white veil while the cloud hangs
    if (haze > 0) { const hg = x.createLinearGradient(0, H, 0, H * .25); hg.addColorStop(0, `rgba(250,250,244,${.32 * haze})`); hg.addColorStop(1, 'rgba(250,250,244,0)'); x.fillStyle = hg; x.fillRect(0, 0, W, H); }
    let alive = false;
    for (const p of P) {
      const u = t - p.t0; if (u < 0) { alive = true; continue; } if (u > p.life) continue; alive = true;
      const k = u / p.life, slow = 1 - Math.exp(-2.6 * u), dx = p.vx * slow / 2.6, dy = p.vy * slow / 2.6;   // fast burst, then it hangs
      const cx = p.x + dx + Math.sin(p.sway + u * 1.7) * 14 * k, cy = p.y + dy - 18 * u, r = p.r0 + p.grow * Math.sqrt(k);
      x.globalAlpha = p.a * Math.min(1, u / .12) * (1 - k) * (1 - k * .3); x.drawImage(puff, cx - r, cy - r, r * 2, r * 2);
    }
    x.globalAlpha = 1;
    if (alive && t < 4) requestAnimationFrame(frame); else cv.remove();
  })(start);
}
function notice(prev, g) {
  if (!prev || prev.id !== g.id) return;
  const t = g.turns[g.turns.length - 1], k = g.id + ':' + g.turns.length;
  if (g.turns.length > prev.turns.length && t && t.result === 'twin' && !fxDone.has(k)) { fxDone.add(k); whenSeen(() => twinFx(g)); }
  if (g.turns.length > prev.turns.length && chalky(g, t) && !fxDone.has(k)) { fxDone.add(k); whenSeen(() => { chalkFx(); if (window.TDSound) TDSound.clip('chalk', .9); }); }
  if (g.turns.length > prev.turns.length && t && t.result === 'bushed' && skinOf(g) === 'original' && !fxDone.has(k)) { fxDone.add(k); whenSeen(() => { if (window.TDSound) TDSound.clip('bush', 1); }); }
  if ((g.undos || []).length > (prev.undos || []).length) splash('Undo', 'The host took back the last turn');
}

/* ---------- identity ---------- */
const myId = () => (!ident ? null : ident.kind === 'google' ? 'u-' + uid : 'p-' + ident.pid);
const W = () => ({dev, uid});
const mySeat = () => ({id: myId(), name: ident.name, kind: ident.kind, uid: ident.kind === 'google' ? uid : null, pid: ident.pid || null, guest: ident.kind === 'guest', ctl: dev});
const prof = pid => profiles.find(p => p.pid === pid);
function setIdent(x) { ident = x; store.set('td-ident-' + env, x && x.kind === 'guest' ? JSON.stringify(x) : 'null'); gflow = null; err = ''; gate = ''; if (net) { net.who = x ? x.name : ''; if (x && x.kind !== 'tv') alerts.refresh(net); } route(); }
const sha = async (pid, pin) => { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('10dice:' + pid + ':' + pin)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); };
function lev(a, b) { const m = a.length, n = b.length, d = Array.from({length: m + 1}, (_, i) => [i]); for (let j = 1; j <= n; j++) d[0][j] = j; for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[m][n]; }
const close = (a, b) => { a = a.toLowerCase(); b = b.toLowerCase(); return lev(a, b) <= Math.min(2, Math.min(a.length, b.length) >> 1) || (a.length >= 3 && b.startsWith(a.slice(0, 3))); };
// A PIN is checked by the database, which never shows it to anyone. Playing as a guest name on this device needs its claim.
async function claim(p, pin) {
  try { await net.set(`claims/${uid}/${p.pid}`, p.pin ? await sha(p.pid, pin) : 'none'); return true; }
  catch (e) { return false; }
}
async function guestSubmit(purpose, name, pin) {
  name = String(name).trim().slice(0, 20); pin = String(pin || '').trim(); err = '';
  if (!name) { err = 'Type a name first.'; return render(); }
  if (pin && !/^\d{4}$/.test(pin)) { err = 'A PIN is exactly 4 digits, or leave it blank.'; return render(); }
  const exact = profiles.find(p => p.name.toLowerCase() === name.toLowerCase());
  // A name that's already taken: its PIN, or having used it on this device settles it. Otherwise ask, so two people never share stats by accident.
  if (exact) {
    if (exact.pin || (exact.name === name && (await net.get(`claims/${uid}/${exact.pid}`).catch(() => null)))) return guestTake(purpose, exact, pin);
    gflow = {purpose, name, pin, sug: [exact.pid], exact: true, text: `Someone called “${exact.name}” already plays here. Is that ${purpose === 'couch' ? 'this player' : 'you'}?`}; return askSug();
  }
  const sug = profiles.filter(p => close(name, p.name) && !links['p-' + p.pid]).map(p => p.pid);
  if (sug.length) { gflow = {purpose, name, pin, sug: sug.slice(0, 5), text: `Nobody is called “${name}” yet. Did you mean one of these?`}; return askSug(); }
  return guestCreate(purpose, name, pin);
}
// The question shows under the form, which a phone's keyboard can cover.
function askSug() { if (document.activeElement) document.activeElement.blur(); render(); const q = document.querySelector('.sugs'); if (q) q.scrollIntoView({block: 'center'}); }
async function guestTake(purpose, p, pin, then) {
  if (links['p-' + p.pid] && links['p-' + p.pid] !== uid) { err = `${p.name} now plays with a Google account. Sign in with that account, or pick another name.`; return render(); }
  if (p.pin && !pin) { err = `${p.name} is taken and protected by a PIN. If that’s you, enter the PIN. If not, pick another name.`; return render(); }
  if (!(await claim(p, pin))) { err = p.pin ? `That PIN doesn’t match ${p.name}.` : PERM; return render(); }
  guestDone(purpose, then ? await then() : p);
}
function guestPick(pid) { const p = prof(pid); if (p && gflow) return guestTake(gflow.purpose, p, gflow.pin); }
// Same player, but with the name written the way it was just typed.
async function guestRespell(pid) {
  const p = prof(pid), f = gflow; if (!p || !f) return;
  const name = f.name; await guestTake(f.purpose, p, f.pin, async () => { try { await net.set(`profiles/${pid}/name`, name); profiles = profiles.map(x => (x.pid === pid ? {...x, name} : x)); return {...p, name}; } catch (e) { return p; } });
}
async function guestCreate(purpose, name, pin) {
  const pid = 'pr' + rid(8), p = {name, by: uid, at: net.now()};
  try {
    const up = {[`profiles/${pid}`]: pin ? {...p, pin: true} : p}; if (pin) up[`pins/${pid}`] = await sha(pid, pin);
    await net.update('', up); const full = {...p, pid, pin: !!pin}; if (!prof(pid)) profiles = profiles.concat(full);
    if (!(await claim(full, pin))) throw new Error('claim'); guestDone(purpose, full);
  } catch (e) { err = PERM; render(); }
}
function guestDone(purpose, p) {
  gflow = null; err = '';
  if (purpose === 'self') return setIdent({kind: 'guest', pid: p.pid, name: p.name});
  if (seatDocs.some(s => s.id === 'p-' + p.pid)) { err = `${p.name} is already at this table.`; return render(); }
  couchOpen = false;
  writeSeat({id: 'p-' + p.pid, name: p.name, kind: 'guest', pid: p.pid, uid: null, guest: true, ctl: dev});
}
async function nameSubmit(name) {
  name = String(name).trim().slice(0, 20); if (!name) { err = 'Type the name you want at the table.'; return render(); }
  try { await net.set('people/' + uid, {name, at: net.now()}); people[uid] = {name}; if (ident) msg = `You’re ${name} from now on. Tables you’re already at keep the old name.`; setIdent({kind: 'google', name}); } catch (e) { err = PERM; render(); }
}
// Bring a player from the old version of the game along, so their games and stats carry on under this sign-in.
async function takeOld(id) {
  const name = oldName(id);
  if (id.startsWith('p-') && prof(id.slice(2)) && prof(id.slice(2)).pin) {
    const pin = String(($('old-pin') || {}).value || '').trim(); if (!pin || !(await claim(prof(id.slice(2)), pin))) { err = `${name} has a PIN. Type it in the box, then tap the name again.`; return render(); }
  } else if (id.startsWith('p-') && !(await claim(prof(id.slice(2)), ''))) { err = PERM; return render(); }
  try { await net.set('links/' + id, uid); links[id] = uid; err = ''; if (ident) { msg = `${name}’s old games now count as yours.`; return render(); } return nameSubmit(name); }
  catch (e) { err = `${name} was already taken by another sign-in. If that’s wrong, ask Evan to undo it in Admin.`; render(); }
}
const oldName = id => (id.startsWith('p-') ? (prof(id.slice(2)) || {}).name : (oldPlayers[id] || {}).name) || '?';
// Old names nobody has picked yet. Only people switched on in Admin may pick one, so a stranger can't become somebody.
const oldFree = () => (isFriend() ? oldLeft() : []);
const oldLeft = () => Object.keys(oldPlayers).filter(id => id.startsWith('u-')).concat(profiles.map(p => 'p-' + p.pid)).filter(id => !links[id]);

/* ---------- routing + data ---------- */
function route() {
  const m = location.hash.match(/^#t-([a-z0-9]{5})$/);
  if (offOpen) { if (m) { offOpen(); offOpen = null; Object.values(hubUnsubs).forEach(u => u()); hubUnsubs = {}; hubSeats = {}; } } else if (!m && member) watchHub();
  if (location.hash === '#test' && ident && canAdmin) { view = 'table'; if (!TEST) openTest(); }
  else if (m && ident && member) { view = 'table'; if (gid !== m[1]) openTable(m[1]); }
  else { if (gid) closeTable(); view = location.hash === '#admin' && canAdmin ? 'admin' : 'home'; }
  render();
}
function go(hash) { if (location.hash === hash) route(); else location.hash = hash; }
function closeTable() {
  rx.reset();
  tUnsubs.forEach(u => { try { u(); } catch (e) {} }); tUnsubs = [];
  if (tbl) { tbl.close(); tbl = null; } present = {}; awaySince = 0; ask = null; if (dlg.open) dlg.close(); // a pop-up about this table goes with it
  gid = null; G = null; seatDocs = []; rollDocs = []; rollsSeen = false; couchOpen = false; busy = ''; err = ''; menuOpen = false;
  ops = [];
  TEST = false; FORCE.length = 0; testOpen = false;
  if (dt) { dt.destroy(); dt = null; }
}
function openTable(id) {
  closeTable(); gid = id; moved = false;
  const rows = v => Object.values(v || {}).filter(Boolean);
  tbl = net.openTable(id, g => applyG(g), () => { err = 'Lost the connection to this table. Go back to Tables and open it again.'; render(); });
  tUnsubs.push(net.watch('react/' + id, v => rx.got(v)));
  tUnsubs.push(net.watch('seats/' + id, v => { seatDocs = rows(v).map(s => ({...s, guest: s.kind === 'guest'})); render(); }));
  tUnsubs.push(net.watch('seen/' + id, v => { present = v || {}; checkHost(); render(); }));
  tUnsubs.push(net.watch('rolls/' + id, v => {
    const prev = new Set(rollDocs.map(x => `${x.key}-${x.r}-${x.id}`)), first = !rollsSeen; rollsSeen = true;
    rollDocs = rows(v).map(x => ({...x, d: [...x.d].map(Number), at: new Date(x.at).toISOString()}));
    // Someone else's roll: let it roll on this screen too instead of just appearing.
    let fresh = false;
    if (!first && !quiet()) rollDocs.forEach(x => { if (!prev.has(`${x.key}-${x.r}-${x.id}`) && x.by !== net.tab) { fresh = true; (x.d || []).forEach((_, i) => tumbleFor(`rd-${x.key}-${x.r}-${x.id}-${i}`)); } });
    render();
    if (fresh) setTimeout(() => { afterRolls(); render(); }, ROLL_MS + 60); else afterRolls();
  }));
}
/* ---------- who is online ---------- */
let onlineAll = {}, onlineSent = '';
const DOING = {free: 'Free', wait: 'At a table', play: 'In a game', watch: 'Watching', over: 'Just finished'};
// Tells the others what this screen is doing. Only when it changes, so it costs next to nothing.
function tellOnline() {
  if (!net) return; let me = null;
  if (ident && member && ident.kind !== 'tv' && net.uid) {
    const g = view === 'table' && gid && !TEST ? G : null;
    const w = !g || !(g.status === 'lobby' || GAME_ST.includes(g.status)) ? 'free' : g.status === 'lobby' ? (lobbySeats().some(s => s.id === myId()) ? 'wait' : 'watch') : !(g.seats || []).some(s => s.id === myId()) ? 'watch' : g.status === 'over' ? 'over' : 'play';
    me = {i: myId(), n: ident.name, w}; if (w !== 'free') me.g = g.id; if (document.hidden) me.h = true;
  }
  const k = JSON.stringify(me); if (k === onlineSent) return; onlineSent = k; net.here(me);
}
document.addEventListener('visibilitychange', tellOnline);
// One entry per person. With several screens open, the one in front of them wins, then the one at a table, then the newest.
function whoIsOn() {
  const by = {}, score = r => (r.h ? 0 : 4) + (r.w === 'free' ? 0 : 2);
  for (const tabs of Object.values(onlineAll)) for (const r of Object.values(tabs || {})) {
    if (!r || !r.i || !r.n || r.i === myId() || clock() - r.at > 24 * 36e5) continue;
    const o = by[r.i]; if (!o || score(r) > score(o) || (score(r) === score(o) && r.at > o.at)) by[r.i] = r;
  }
  return Object.values(by).sort((a, b) => !!a.h - !!b.h || a.n.localeCompare(b.n));
}
function avatar(r) {
  let n = 0; for (const c of r.i) n = (n * 31 + c.charCodeAt(0)) % 360;
  const l = r.n.trim().split(/\s+/).slice(0, 2).map(x => [...x][0] || '').join('').toUpperCase();
  return `<span class="av" style="--hue:${n}" aria-hidden="true">${esc(l)}<i class="${r.h ? 'away' : r.w === 'free' ? 'free' : 'busy'}"></i></span>`;
}
// link: tapping someone who is at a table opens that table.
function onlineRow(list, link) {
  return `<div class="onrow">${list.map(r => {
    const at = link && r.w !== 'free' && /^[a-z0-9]{5}$/.test(r.g || ''), text = `${avatar(r)}<b>${esc(r.n)}</b><small>${r.h ? 'Away' : DOING[r.w] || ''}${r.g && r.w !== 'free' ? `<br>${esc(String(r.g).toUpperCase())}` : ''}</small>`;
    return at ? `<button class="onp" data-act="open" data-v="${esc(r.g)}" aria-label="${esc(`${r.n}: ${r.h ? 'Away' : DOING[r.w]}, open table ${r.g.toUpperCase()}`)}">${text}</button>` : `<span class="onp">${text}</span>`;
  }).join('')}</div>`;
}
const onlinePanel = () => { const l = whoIsOn(); return `<section class="online"><h3>Who’s on${l.length ? ` <span class="tag">${l.length}</span>` : ''}</h3>${l.length ? onlineRow(l, true) : '<p class="empty">Nobody else has 10 Dice open right now.</p>'}</section>`; };
/* ---------- live reactions ---------- */
const rx = reactions({
  send: e => { if (gid && !TEST && net.online) net.react(gid, e); }, // with no signal they only show here; sending them later would make no sense
  changed: () => { if (view === 'table' && G) render(); },
  name: () => (ident && ident.name) || '', now: clock, mine: () => net && net.tab
});
const rxBtn = g => (ident && ident.kind !== 'tv' && (WATCHERS_CAN_SEND || TEST || seatedHere(g)) ? `<button class="ghost rxbtn" data-act="react" aria-expanded="${rx.isOpen()}" aria-label="Send a reaction">${RX_ICON}</button>` : '');
/* ---------- who is here ---------- */
const AWAY_MS = 15000;
const isHere = u => !!present[u];
function checkHost() { if (!G || TEST || isHere(G.host)) awaySince = 0; else if (!awaySince) awaySince = Date.now(); }
setInterval(() => { if (!gid || TEST) return; checkHost(); if (awaySince) { paintGame(); lobbyTakeover(); } }, 3000);
// A table can't launch without its host. If the host closed the game or lost signal, the next in line takes over after 30 seconds.
let takingOver = false;
async function lobbyTakeover() {
  if (!G || G.status !== 'lobby' || takingOver || Date.now() - awaySince < 30000 || !net.online) return;
  const n = nextHost(G); if (!n || n.uid !== uid) return;
  takingOver = true; const was = err; if (!(await handOver(n, 'the host was away'))) err = was; takingOver = false; render();
}
// Everyone else with a seat who has this table open right now.
const othersHere = g => [...new Set(g.seats.map(s => s.ctl))].filter(u => u && u !== uid && isHere(u));
const seatedHere = g => g.seats.some(s => T.controls(s, W()));
const nameOfDev = (g, u) => (g.seats.find(s => s.ctl === u && (s.uid === u || !s.guest)) || g.seats.find(s => s.ctl === u) || {}).name || '?';
const hostAway = g => !T.isHost(g, W()) && !isHere(g.host) && awaySince && Date.now() - awaySince >= AWAY_MS;
function applyG(d) {
  if (quiet() && net.online) setTimeout(() => { quietUntil = 0; }, 50); // this is the catching up; anything after it is live again
  if (!d) { G = null; return render(); }
  if (writing || ops.length) return; // our own save is in flight; flush() picks up the newest version right after
  if (G && G.id === d.id && d.v === G.v) return;
  const prev = G; G = d; notice(prev, d); afterRolls();
  // Same player, new phone: the phone that opened the table last gets the seat. Checked once per opening, so two phones don't fight over it.
  const mine = ident && ident.kind !== 'tv' && GAME_ST.includes(d.status) && d.status !== 'over' && d.seats.find(s => s.id === myId());
  const first = !moved; moved = true;
  if (first && mine && mine.ctl !== uid) commit(g => T.moveSeat(g, myId(), uid));
  render();
}
let moved = false;
/* Saving moves so every screen ends up with every move.
   Each move is kept as a small action with its dice already decided. The database takes a save only if it is the
   very next version of the table. If someone else got in first, the action is redone on top of theirs, and it only
   counts if it still makes sense there, so nobody's roll is erased and nobody's roll happens twice. */
let writing = false, ops = [];
function commit(fn) {
  if (!G) return Promise.resolve(false);
  const g = JSON.parse(JSON.stringify(G));
  if (fn(g) === false) return Promise.resolve(false);
  const prev = G; G = g; if (TEST) g.v++; notice(prev, g); ops.push(fn); render(); return flush();
}
// A move made on one position must not be replayed on another.
const at = fn => { const n = G.turns.length, m = G.cur ? G.cur.moves.length : -1, u = (G.undos || []).length; return g => (g.turns.length === n && (g.cur ? g.cur.moves.length : -1) === m && (g.undos || []).length === u ? fn(g) : false); };
let flushing = null;
function flush() {
  if (TEST) { ops = []; return Promise.resolve(true); } // test tables live only on this device
  return flushing || (flushing = doFlush().finally(() => { flushing = null; }));
}
async function doFlush() {
  const t = tbl; if (!t) return false; let ok = true, tries = 0; writing = true; const copy = x => JSON.parse(JSON.stringify(x));
  while (ops.length && tbl === t) {
    const mine = ops.slice(); let out = net.read(t), changed = false; if (!out) break;
    for (const fn of mine) { const tryG = copy(out); if (fn(tryG) !== false) { out = tryG; changed = true; } }
    if (!changed) { ops.splice(0, mine.length); ok = false; continue; }
    let res; try { res = await net.save(t, out); } catch (e) { res = 'denied'; }
    if (tbl !== t) break;
    if (res === 'stale' && ++tries < 25) continue;
    ops.splice(0, mine.length); tries = 0; ok = res === 'ok'; err = ok ? '' : PERM;
  }
  writing = false;
  if (tbl === t) { const g = net.read(t); if (g) { const prev = G; G = g; notice(prev, g); afterRolls(); } render(); if (ops.length) return doFlush(); }
  return ok;
}
async function writeSeat(s) {
  const doc = {id: s.id, name: s.name, kind: s.kind, uid: s.uid || null, pid: s.pid || null, ctl: s.ctl, at: s.at || net.stamp}; // the database's clock, so who sat down first doesn't depend on each phone's
  try { await net.set(`seats/${gid}/${s.id}`, doc); } catch (e) { err = PERM; } render();
}
async function removeSeat(id) { if (G && G.origBy && id === 'u-' + G.origBy) await toPlain(); try { await net.set(`seats/${gid}/${id}`, null); } catch (e) { err = PERM; } render(); }
const lobbySeats = () => { const order = (G && G.order) || []; return seatDocs.slice().sort((a, b) => { const ia = order.indexOf(a.id), ib = order.indexOf(b.id); return (ia < 0 ? 1e9 : ia) - (ib < 0 ? 1e9 : ib) || (a.at - b.at); }); };
const keyedRolls = key => rollDocs.filter(r => r.key === key);
const openKey = () => 'o' + ((G && G.openEpoch) || 1);
const openingState = () => T.deriveRolls(lobbySeats().map(s => s.id), keyedRolls(openKey()), true);
// One throw for everyone who still needs to roll: every die is decided, they all roll at once, then the rolls are saved.
async function doRollAll(key, r, ids, n) {
  if (busy || !ids.length) return;
  const at = iso(), docs = ids.map(id => { const d = T.roll(n); return {key, r, id, d, t: T.sum(d), by: net.tab, at}; });
  busy = 'all:' + key; pendAll = {}; pendR = r; docs.forEach(x => { pendAll[x.id] = x.d; x.d.forEach((_, i) => tumbleFor(`rl-${x.id}-${i}`)); }); render();
  await wait(ROLL_MS + 80);
  try {
    // A roll is written once. If someone else threw these dice first, theirs stand and arrive on their own.
    if (TEST) rollDocs = rollDocs.concat(docs);
    else await Promise.all(docs.map(x => net.setOnce(`rolls/${gid}/${key}-${r}-${x.id}`, {...x, d: x.d.join(''), n: String(r), at: net.now()}, got => got.by === net.tab)));
  } catch (e) { err = PERM; }
  busy = ''; pendAll = {}; afterRolls(); render();
}
function afterRolls() {
  if (!G) return;
  if (G.status === 'rolloff' && G.ro) {
    const k = G.ro.key, res = T.deriveRolls(G.seats.map(s => s.id), keyedRolls(k), false);
    if (res.winner && resolving !== k) { resolving = k; setTimeout(() => commit(g => T.resolveRolloff(g, k, res)), 900); }
  }
  if (G.status === 'tiebreak' && G.tb) {
    const k = G.tb.key, res = T.deriveRolls(G.tb.players.map(p => G.seats[p].id), keyedRolls(k), false);
    if (res.winner && resolving !== k) { resolving = k; setTimeout(() => commit(g => T.resolveTiebreak(g, k, res)), 900); }
  }
}

/* ---------- stats ---------- */
// One person, one row: old players and guest names that moved to a Google sign-in count under it.
const pkey = s => { const o = s.uid ? links['u-' + s.uid] : s.pid ? links['p-' + s.pid] : null; return o ? 'u:' + o : s.uid ? 'u:' + s.uid : s.pid ? 'p:' + s.pid : s.guest ? 'g:' + String(s.name).toLowerCase().trim() : 'u:' + s.id; };
// A game scored at a real table with the Scorekeeper, in the shape of a game played here. Everyone linked to a player gets it
// in their stats, in one total with the games played here. People who weren't linked are left out.
function fromTabletop(id, x) {
  try {
    const g = JSON.parse(x.data), ids = Array.isArray(g.ids) ? g.ids : [], n = g.players.length, rounds = (g.opening && g.opening.rounds) || [];
    if (!ids.some(Boolean)) return null;
    // ids follows the seats around the table, players starts with whoever won the opening roll. The Scorekeeper's playerIds() does the same.
    let w = 0; if (Array.isArray(g.clockwise) && g.status !== 'opening' && rounds.length) w = rounds[rounds.length - 1].rolls.reduce((a, q) => (q.t > a.t ? q : a)).p;
    const seats = g.players.map((name, i) => { const to = ids[(i + w) % n]; return {id: to || `t-${i}`, name, ...(!to ? {nobody: true} : to.startsWith('p-') ? {pid: to.slice(2), guest: true} : {uid: to.slice(2)})}; });
    return {...g, id, seats, tabletop: true, createdAt: g.startedAt, updatedAt: g.updatedAt || g.startedAt, rolloffs: g.rolloffs || []};
  } catch (e) { return null; }
}
// A game nobody finished. Its turns count for odds and player stats; wins and final scores don't.
const early = g => g.status === 'abandoned' || (GAME_ST.includes(g.status) && g.status !== 'over' && !recent(g, 12));
const counted = g => Array.isArray(g.seats) && Array.isArray(g.turns) && !!g.turns.length && (g.status === 'over' || early(g));
function stats(list) {
  const P = new Map(), turns = [];
  list.forEach(g => {
    let tot; try { tot = T.totals(g); } catch (e) { return; }
    g.seats.forEach((s, p) => {
      if (s.nobody) return;
      const k = pkey(s);
      if (!P.has(k)) P.set(k, {key: k, name: k.startsWith('u:') && people[k.slice(2)] ? people[k.slice(2)].name : s.name, kind: k.startsWith('u:') ? (people[k.slice(2)] ? 'Google' : 'Old account') : 'Guest', games: 0, early: 0, wins: 0, totals: 0, turns: 0, score: 0, best: null, pentagon: 0, f93: 0, gam: 0, gamWin: 0, twin: 0, bushed: 0, fill: 0, fillSum: 0, first: 0, firstWins: 0, rolls: 0, rollTurns: 0, maxRolls: 0, avgSum: 0, avgN: 0, minFinal: null, maxFinal: null});
      const a = P.get(k);
      if (g.status === 'over') {
        a.games++; if (g.winner === p) a.wins++; a.totals += tot[p] || 0; a.avgSum += tot[p] || 0; a.avgN++;
        const fin = tot[p] || 0; if (a.minFinal === null || fin < a.minFinal) a.minFinal = fin; if (a.maxFinal === null || fin > a.maxFinal) a.maxFinal = fin;
        if (p === 0) { a.first++; if (g.winner === 0) a.firstWins++; }
      } else a.early++;
      g.turns.filter(t => t.p === p).forEach(t => {
        const sc = t.result === 'bushed' ? 0 : Number(t.score) || 0; a.turns++; a.score += sc; if (a.best === null || sc < a.best) a.best = sc;
        if (a[t.result] !== undefined) a[t.result]++;
        if (t.result === 'fill') a.fillSum += t.score;
        if (t.gamble) { a.gam++; if (t.score < 0) a.gamWin++; }
        const rolled = (t.moves || []).length || t.rolls || 0;
        if (rolled) { a.rollTurns++; a.rolls += rolled; a.maxRolls = Math.max(a.maxRolls, rolled); }
      });
    });
    turns.push(...g.turns);
  });
  return {players: [...P.values()].sort((a, b) => b.wins / (b.games || 1) - a.wins / (a.games || 1) || b.games - a.games || b.turns - a.turns), turns};
}
const avgFinal = a => a.avgN ? T.fmt(Math.round(a.avgSum / a.avgN)) : '–';
const minMax = a => a.minFinal === null ? '–' : `${T.fmt(a.minFinal)} / ${T.fmt(a.maxFinal)}`;
const pct = (a, b) => (b ? Math.round(100 * a / b) + '%' : '–');

/* ---------- views ---------- */
function renderWho() {
  const btn = (a, l) => `<button data-act="${a}">${l}</button>`;
  whoEl.innerHTML = !ident || !ready || gate ? '' : ident.kind === 'tv' ? `<span class="whoami">TV screen</span>${view !== 'home' ? btn('hub', 'Tables') : ''}${btn('switch', 'Stop watching')}`
    : `<span class="whoami"><span class="lbl">Playing as </span><b>${esc(ident.name)}</b><span class="lbl"> · ${ident.kind === 'google' ? 'Google account' : 'guest'}</span></span>${canAdmin && view !== 'admin' ? btn('admin', 'Admin') : ''}${view !== 'home' ? btn('hub', 'Tables') : ''}${btn('invite', 'Invite')}${btn('tv', 'Show on TV')}${btn('switch', ident.kind === 'google' ? 'Sign out' : 'Switch player')}`;
}
/* ---------- pop-ups that explain what a button does before it does it ---------- */
const dlg = document.createElement('dialog'); dlg.id = 'ask'; document.body.appendChild(dlg);
dlg.addEventListener('close', () => { ask = null; });
dlg.addEventListener('click', ev => { if (ev.target === dlg) dlg.close(); });
// choices: [label, what happens, function, 'primary' or '']
function askUser(title, text, choices, stay = 'Never mind') {
  menuOpen = false; ask = {choices};
  dlg.innerHTML = `<h2>${esc(title)}</h2>${text ? `<p class="sub">${text}</p>` : ''}${choices.map(([label, what, , cls], i) => `<div class="choicebox"><button class="wide ${cls || ''}" data-ask="${i}">${esc(label)}</button>${what ? `<p class="note">${what}</p>` : ''}</div>`).join('')}<button class="wide ghost" data-ask="-1">${esc(stay)}</button>`;
  if (!dlg.open) dlg.showModal();
}
dlg.addEventListener('click', ev => { const b = ev.target.closest('[data-ask]'); if (!b) return; const c = ask && ask.choices[+b.dataset.ask]; dlg.close(); if (c) c[2](); });
const COUNTS = 'Nobody wins, but every turn played still counts in the odds and in each player’s stats.';
const names = l => l.map(esc).join(l.length === 2 ? ' and ' : ', ');
function askEnd(g) { askUser('End this game for everyone?', '', [['End the game', `The game stops on every screen and can’t be picked up again. ${COUNTS}`, () => endGame(), 'primary']], 'Keep playing'); }
// Test version only: three sounds to compare on a real phone, and what the sound engine says about itself.
function soundCheck() {
  const S = window.TDSound; if (!S) return;
  if (!S.isOn()) return askUser('Sound check', 'Sound is off, so there is nothing to hear.', [['Turn sound on', '', () => { act('sound'); setTimeout(soundCheck, 1200); }, 'primary']], 'Leave it off');
  const r = S.report(), top = parseInt(getComputedStyle(document.body).paddingTop) || 0;
  askUser('Sound check', `Tap each one and listen.<br><span class="note">Version ${esc(document.documentElement.dataset.version)} · engine ${esc(r.engine)}${r.moving ? '' : ', stuck'} · clock ${r.clock.toFixed(1)} · delay ${r.delay} ms · engines ${r.builds} · mode ${esc(r.mode)} · Home Screen ${navigator.standalone ? 'yes' : 'no'} · top ${top} · ${innerWidth}×${innerHeight} of ${screen.width}×${screen.height}</span>`,
    [['A: turn chime', '', () => { S.ding(); setTimeout(soundCheck, 1200); }, 'primary'], ['B: dice', '', () => { S.land(); setTimeout(soundCheck, 1200); }, 'primary'], ['C: the other way', '', () => { S.mediaDing().catch(() => {}); setTimeout(soundCheck, 1200); }, 'primary']], 'Done');
}
async function endGame() { if (await commit(g => T.endEarly(g, ident.name))) go('#tables'); }
// Who takes over when the host goes: whoever sat down first, out of the people who have the table open now.
function nextHost(g) {
  const lobby = g.status === 'lobby', ids = lobby ? null : new Set(g.seats.map(s => s.id));
  const l = seatDocs.filter(s => (lobby || ids.has(s.id)) && s.ctl !== g.host && isHere(s.ctl)).sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));
  if (!l.length) return null;
  const mine = l.filter(s => s.ctl === l[0].ctl); return {uid: l[0].ctl, name: (mine.find(s => s.uid) || mine[0]).name};
}
const handOver = (n, why) => commit(g => T.setHost(g, n.uid, n.name, why));
// Leaving a table that hasn't started yet.
function askLeaveLobby() {
  const g = G, host = T.isHost(g, W()), mine = seatDocs.filter(s => s.ctl === uid), next = host ? nextHost(g) : null, to = next ? ` ${esc(next.name)} becomes the host and can launch the game.` : '';
  if (!host && !mine.length) return go('#tables');
  const pass = async () => { if (next && T.isHost(G, W())) await handOver(next, `${ident.name} left`); };
  const leave = async () => { if (G.origBy === uid) await toPlain(); await pass(); for (const s of mine) await net.set(`seats/${g.id}/${s.id}`, null).catch(() => {}); go('#tables'); };
  const others = seatDocs.some(s => s.ctl !== uid);
  askUser('Leave this table?', '', [
    ...(host && !others ? [['Close the table', 'Nobody else has joined yet. It disappears from everyone’s list.', async () => { if (await commit(x => { if (x.status !== 'lobby') return false; x.status = 'abandoned'; x.endedEarly = true; })) go('#tables'); }, 'primary']]
      : [['Leave the table', `You give up your seat, and the table stays open for the others.${to}`, leave, 'primary']]),
    [mine.length ? 'Step out, keep my seat' : 'Step out', `You can come back from Tables.${next ? to : host ? ' If you’re still away when someone else is here, they become the host.' : ' If the game launches while you’re away, you’re still in it.'}`, async () => { await pass(); go('#tables'); }]], 'Stay');
}
// Leaving never ends a game that someone else still has open.
function askLeave() {
  const g = G; if (g && !TEST && g.status === 'lobby') return askLeaveLobby();
  if (!g || TEST || !['playing', 'rolloff', 'tiebreak'].includes(g.status) || !seatedHere(g)) return go('#tables');
  const others = othersHere(g), host = T.isHost(g, W()), next = host && others.length ? nextHost(g) : null;
  if (!others.length) return askUser('You’re the last one here', 'Nobody else has this game open.', [
    ['End the game', `This closes the game for good. ${COUNTS}`, () => endGame(), 'primary'],
    ['Leave it open for later', 'The game waits as it is. Anyone in it can rejoin from Tables. If nobody touches it for 12 hours it ends by itself.', () => go('#tables')]], 'Keep playing');
  const mine = g.status === 'playing' && !g.awaitPass && T.controls(g.seats[g.turnIdx], W());
  askUser('Leave this game?', '', [
    ['Leave, keep the game open', `Only you leave. ${names(others.map(u => nameOfDev(g, u)))} can keep playing, and your seat and score stay put. Rejoin from Tables any time.${next ? ` ${esc(next.name)} becomes the host.` : ''}${mine ? ` It’s your turn: ${next ? esc(next.name) : 'the host'} can roll for you while you’re away.` : ''}`,
      async () => { if (next) await handOver(next, `${ident.name} left`); go('#tables'); }, 'primary'],
    ...(host ? [['End the game for everyone', `The game stops on every screen and can’t be picked up again. ${COUNTS}`, () => endGame()]] : [])], 'Stay');
}
function render() {
  tablePack(); renderWho(); tellOnline();
  if (window.TDSound && !(gid && G && G.status !== 'lobby' && view !== 'admin')) TDSound.heart(false);
  document.body.classList.toggle('skin-generic', !!(gid && G && view !== 'admin' && skinOf(G) === 'generic'));
  document.body.classList.toggle('skin-original', !!(gid && G && view !== 'admin' && skinOf(G) === 'original'));
  if (!ready) return;
  const gated = gate || (!ident && 'who');
  if (gated) { if (dt) { dt.destroy(); dt = null; } const h = gateView(gated); if (app.__h !== h || app.__key !== 'gate') { const keep = [...app.querySelectorAll('input[id]')].map(i => [i.id, i.value]); app.__key = 'gate'; app.innerHTML = h; app.__h = h; keep.forEach(([id, v]) => { if ($(id) && v) $(id).value = v; }); } return; }
  const f = document.activeElement, fid = f && /INPUT|SELECT/.test(f.tagName) ? f.id : null, vals = {};
  app.querySelectorAll('input[id],select[id]').forEach(i => { vals[i.id] = i.value; });
  if (ident && view !== 'admin' && gid && G && GAME_ST.includes(G.status)) return renderGame();
  if (dt) { dt.destroy(); dt = null; }
  const body = view === 'admin' ? adminView() : gid ? tableView() : hubView();
  const page = (err ? `<p class="err" role="alert">${esc(err)}</p>` : '') + (msg ? `<p class="okmsg">${esc(msg)}</p>` : '') + body;
  // A table's lobby (and its opening roll) updates in place; other pages are redrawn.
  const pageKey = ident && view === 'table' && gid ? 'lobby:' + gid : '';
  if (pageKey && app.__key === pageKey) morphHTML(app, page); else { app.innerHTML = page; app.__h = page; }
  app.__key = pageKey;
  Object.keys(vals).forEach(id => { const i = $(id); if (i && i.type !== 'password' || (i && vals[id])) i.value = vals[id]; });
  if (fid && $(fid)) $(fid).focus();
}
const gErr = () => (err ? `<p class="err" role="alert">${esc(err)}</p>` : '');
function gateView(k) {
  if (k === 'offline') return `<section class="panel onb"><h2>Can’t reach the game</h2><p class="sub">${esc(offline)}</p><button class="primary" data-act="reload">Try again</button></section>`;
  if (k === 'name') { // signed in with Google for the first time
    const fn = net.firstName, free = oldFree().map(id => [id, oldName(id)]), near = free.filter(([, n]) => fn && close(fn, n)), pick = (near.length ? near : free).sort((a, b) => a[1].localeCompare(b[1])), more = near.length && free.length > near.length;
    const b = ([id, n]) => `<button data-act="oldpick" data-v="${esc(id)}">That’s me: <b>${esc(n)}</b> <span class="note">${id.startsWith('u-') ? 'Claude sign-in' : 'guest'}${id.startsWith('p-') && prof(id.slice(2)).pin ? ' · has a PIN' : ''}${played(id)}</span></button>`;
    return `<section class="onb"><h2>Welcome</h2>${gErr()}<div class="grid2">${free.length ? `<section class="panel"><h3>Played before?</h3><p class="sub">Pick your old name to keep your games and stats. This can only be done once per name.</p><div class="sugs">${pick.map(b).join('')}</div>${more ? `<details style="margin-top:12px"><summary>Show everyone</summary><div class="sugs">${free.filter(x => !near.includes(x)).map(b).join('')}</div></details>` : ''}${free.some(([id]) => id.startsWith('p-') && prof(id.slice(2)).pin) ? '<label for="old-pin">PIN <span class="note">(only if that name has one)</span></label><input id="old-pin" type="password" inputmode="numeric" maxlength="4" autocomplete="off">' : ''}</section>` : ''}
    ${!isFriend() && oldLeft().length ? '<section class="panel"><h3>Played before?</h3><p class="sub">Pick any name for now. Once Evan switches you on in Admin, your old name and stats are waiting on the Tables page.</p></section>' : ''}
    <section class="panel"><h3>${free.length ? 'New here?' : 'Your name'}</h3><form data-form="gname"><label for="c-name">Your name at the table</label><input id="c-name" maxlength="20" value="${esc(fn)}"><button class="primary wide" style="margin-top:14px" type="submit">Continue</button></form></section></div></section>`;
  }
  return `<section class="onb"><h2>Who’s playing on this device?</h2><p class="sub">Choose how your scores are saved.</p>${gErr()}
  <div class="grid2"><section class="panel choice"><h3>Sign in with Google</h3><p class="sub">Your games and stats follow you to any phone, PC or tablet, and nobody else can play as you.</p><button class="primary wide" data-act="google" ${busy === 'google' ? 'disabled' : ''}>${busy === 'google' ? 'Waiting for Google…' : 'Continue with Google'}</button></section>
  <section class="panel choice"><h3>Play as a guest</h3><p class="sub">No account needed. Use the same name each time to keep your stats. A PIN stops others from using your name.</p>
  <form data-form="gself"><label for="g-name">Your name</label><input id="g-name" maxlength="20"><label for="g-pin">PIN <span class="note">(optional, 4 digits)</span></label><input id="g-pin" type="password" inputmode="numeric" maxlength="4" autocomplete="off"><button type="submit">Continue as a guest</button></form>${gflow && gflow.purpose === 'self' ? sugView() : ''}</section>${tvPanel()}</div></section>`;
}
const played = id => { const n = done.filter(g => g.status === 'over' && !g.excluded && (g.seats || []).some(s => (s.uid ? 'u-' + s.uid : 'p-' + s.pid) === id)).length; return n ? ` · ${n} game${n === 1 ? '' : 's'}` : ''; };
const tvPanel = () => `<section class="panel choice"><h3>This is a TV</h3><p class="sub">On your phone, open the game and tap Show on TV. Then type the 6 letters here.</p><form data-form="tv"><label for="tv-code">Code</label><input id="tv-code" class="code6" maxlength="6" autocomplete="off" autocapitalize="characters" spellcheck="false"><button type="submit">Watch</button></form></section>`;
function sugView() {
  if (gflow.exact) {
    const p = prof(gflow.sug[0]); if (!p) return '';
    return `<div class="sugs"><p class="note" style="margin:0">${esc(gflow.text)}</p><button data-act="gpick" data-v="${esc(p.pid)}">Yes, play as <b>${esc(p.name)}</b>${p.pin ? ' · has a PIN' : ''}</button>${p.name !== gflow.name ? `<button data-act="grespell" data-v="${esc(p.pid)}">Yes, and write it <b>${esc(gflow.name)}</b></button>` : ''}<button data-act="gother">No, that’s someone else</button></div>`;
  }
  return `<div class="sugs"><p class="note" style="margin:0">${esc(gflow.text)}</p>${gflow.sug.map(pid => { const p = prof(pid); return p ? `<button data-act="gpick" data-v="${esc(pid)}">That’s me: <b>${esc(p.name)}</b>${p.pin ? ' · has a PIN' : ''}</button>` : ''; }).join('')}<button data-act="gnew">No, create a new player called <b>${esc(gflow.name)}</b></button></div>`;
}
const recent = (g, h) => Date.parse(g.updatedAt || g.createdAt) > clock() - 36e5 * h;
function ensureHubSubs(ids) {
  Object.keys(hubUnsubs).forEach(id => { if (!ids.includes(id)) { try { hubUnsubs[id](); } catch (e) {} delete hubUnsubs[id]; delete hubSeats[id]; } });
  ids.slice(0, 12).forEach(id => { if (!hubUnsubs[id]) hubUnsubs[id] = net.watch('seats/' + id, v => { hubSeats[id] = Object.values(v || {}); if (view === 'home' && ident) render(); }); });
}
const lastActive = g => Math.max(Date.parse(g.updatedAt || g.createdAt) || 0, ...(hubSeats[g.id] || []).map(x => x.at || 0));
const iHost = g => (g.hostDev ? g.hostDev === dev : g.host === uid);
// The switch for "a table is open" alerts on this phone.
function alertRow() {
  const s = alerts.state(net); if (s === 'none' || s === 'no') return '';
  return `<div class="alertrow"><span><b>Table alerts ${s === 'on' ? 'are on' : 'are off'}</b><span class="note">${s === 'on' ? 'This device gets a notification when a friend opens a table.' : 'Get a notification on this device when a friend opens a table.'}</span></span><button class="small" data-act="alerts" ${busy === 'alerts' ? 'disabled' : ''}>${busy === 'alerts' ? 'One moment…' : s === 'on' ? 'Turn off' : 'Turn on'}</button></div>`;
}
async function switchAlerts() {
  const s = alerts.state(net); if (busy) return;
  if (s === 'home') return askUser('Add the game to your Home Screen first', 'iPhones only allow notifications from games on the Home Screen.<ol class="steps"><li>Tap <b>Copy your link</b> below.</li><li>In Safari, tap the Share button, then <b>Add to Home Screen</b>, then <b>Add</b>.</li><li>Open 10 Dice from the new icon. If it asks for a link, paste it.</li><li>Sign in, then tap <b>Turn on</b> here again.</li></ol>', [['Copy your link', '', () => copy(`${location.origin}${location.pathname}${member.key === 'open' ? '' : '#k=' + member.key}`, 'Your link'), 'primary']], 'Close');
  if (s === 'blocked') return askUser('Notifications are blocked', 'This device is set to block notifications from the game. Allow them for this page in your browser’s or phone’s settings, then come back and turn alerts on.', [], 'Close');
  busy = 'alerts'; err = ''; render();
  try { if (s === 'on') { await alerts.turnOff(net); msg = 'Table alerts are off on this device.'; } else if (await alerts.turnOn(net)) msg = 'Table alerts are on for this device.'; }
  catch (e) { err = s === 'on' ? 'Alerts couldn’t be turned off. Check your signal and try again.' : 'Alerts couldn’t be turned on. Check your signal and try again.'; }
  busy = ''; render();
}
function hubView() {
  const tv = ident.kind === 'tv', open = openGames.filter(g => g.status === 'lobby' && lastActive(g) > clock() - 6 * 36e5), inplay = openGames.filter(g => ['playing', 'rolloff', 'tiebreak'].includes(g.status) && recent(g, 12));
  ensureHubSubs(open.map(g => g.id));
  let h = `${onlinePanel()}<section class="hub"><h2>Pick a table</h2><p class="sub">Start your own table, or join one a friend opened. Once a game launches, nobody new can sit down, but its players can leave and rejoin, and anyone can watch.</p>
  <div class="grid2"><section class="panel"><h3>Start a new table</h3><p class="sub">You’ll be the host: friends join from this list, you set who goes first, then you launch the game.</p><button class="primary wide" data-act="create" ${tv ? 'disabled' : ''}>Start a new table</button></section><section>
  <h3>Open tables · waiting for players</h3><div class="tables">`;
  h += !gamesLoaded ? '<p class="empty pulse">Looking for tables…</p>' : open.length ? open.map(g => {
    const ss = hubSeats[g.id] || [], mine = ss.some(s => s.id === myId() || s.ctl === dev), canClose = !tv && (iHost(g) || (hubSeats[g.id] && !ss.length));
    return `<div class="tbl"><span><b>${esc(String(g.id).toUpperCase())}</b> <span class="tag">host: ${esc(g.hostName || '?')}${iHost(g) ? ' (you)' : ''}</span> <span class="tag ver-${skinOf(g)}">${skinOf(g) === 'generic' ? 'Generic' : 'Original'}</span></span><span class="row">${canClose ? `<button class="small" data-act="closetbl" data-v="${esc(g.id)}">Close</button>` : ''}<button class="primary" data-act="open" data-v="${esc(g.id)}">${tv ? 'Watch' : mine ? 'Go back in' : 'Join'}</button></span><span class="ppl">${ss.length ? `${ss.length} seated: ${ss.map(s => esc(s.name)).join(', ')}` : hubSeats[g.id] ? 'Nobody seated yet' : 'Checking who’s here…'}</span></div>`;
  }).join('') : '<p class="empty">No open tables right now. Start one!</p>';
  h += '</div>' + (tv ? '' : alertRow()) + '<h3 style="margin-top:20px">Games in progress</h3><div class="tables">';
  h += inplay.length ? inplay.map(g => {
    const mine = (g.seats || []).some(s => T.controls(s, W()) || s.id === myId());
    return `<div class="tbl locked"><span><b>${esc(String(g.id).toUpperCase())}</b> <span class="tag live">Round ${g.round} of 10</span> <span class="tag ver-${skinOf(g)}">${skinOf(g) === 'generic' ? 'Generic' : 'Original'}</span></span><span class="row">${iHost(g) ? `<button class="small" data-act="closetbl" data-v="${esc(g.id)}">End game</button>` : ''}<button class="${mine ? 'primary' : ''}" data-act="open" data-v="${esc(g.id)}">${mine ? 'Rejoin' : 'Watch'}</button></span><span class="ppl">${(g.seats || []).map(s => esc(s.name)).join(', ')}</span></div>`;
  }).join('') : '<p class="empty">Nothing in progress.</p>';
  h += '</div></section></div></section>';
  const s = stats(games.filter(g => !g.excluded && counted(g))), top = s.players.filter(a => a.games);
  h += `<section style="margin-top:32px"><h2 style="font-size:28px">Leaderboard</h2>${top.length ? `<div class="scroll"><table><thead><tr><th>Player</th><th>Games</th><th>Wins</th><th>Win %</th><th>Avg final</th><th title="Lowest and highest final total in any finished game">Min/Max</th><th>${esc(ABBR.bushed)}</th><th title="Most single-die rolls in one turn">Most rolls in a turn</th></tr></thead><tbody>${top.slice(0, 10).map(a => `<tr><td>${esc(a.name)} <span class="tag">${a.kind}</span></td><td>${a.games}</td><td>${a.wins}</td><td>${pct(a.wins, a.games)}</td><td>${avgFinal(a)}</td><td style="white-space:nowrap">${minMax(a)}</td><td>${a.bushed}</td><td>${a.maxRolls || '–'}</td></tr>`).join('')}</tbody></table></div>${canAdmin ? '<p class="note">Full player and game stats are in <button class="small" data-act="admin">Admin</button></p>' : ''}` : '<p class="empty">Finish a game and the leaderboard fills in.</p>'}</section>`;
  if (ident.kind === 'google') h += `<details class="oldlink" id="rename"><summary>Change your name</summary><form data-form="gname"><label for="c-name">Your name at the table</label><input id="c-name" maxlength="20" value="${esc(ident.name)}"><button type="submit" style="margin-top:10px">Save name</button></form></details>`;
  const mineOld = ident.kind === 'google' ? oldFree() : [];
  if (mineOld.length) h += `<details class="oldlink"><summary>Missing your old stats?</summary><p class="note">Pick the name you used before. This can only be done once per name.</p><div class="sugs">${mineOld.map(id => `<button class="small" data-act="oldpick" data-v="${esc(id)}">That was me: <b>${esc(oldName(id))}</b>${played(id)}</button>`).join('')}</div><label for="old-pin">PIN <span class="note">(only if that name has one)</span></label><input id="old-pin" type="password" inputmode="numeric" maxlength="4" autocomplete="off"></details>`;
  return h;
}
function tableView() {
  if (!G) return `<p class="empty pulse">Opening table ${esc(gid.toUpperCase())}…</p><button data-act="hub">Back to tables</button>`;
  if (G.status === 'abandoned') return `<section class="panel"><h2>${G.turns.length ? 'This game was ended early' : 'This table was closed'}</h2><p class="sub">${G.turns.length ? COUNTS : 'It was closed before the game started.'}</p><button data-act="hub">Back to tables</button></section>`;
  if (G.status === 'lobby') return lobbyView(G);
  if (GAME_ST.includes(G.status)) return '';
  return '';
}
// Every player's roll for one roll-off, in rows. One button rolls everyone who still needs to roll, all at once.
function rollRows(ids, st, key, nameOf, canAll, waitFor) {
  const rolling = busy === 'all:' + key, need = st.need || [];
  const rows = ids.map(id => {
    const mine = st.rounds.map(r => r.rolls.find(x => x.id === id)).filter(Boolean), cur = (st.current || []).find(x => x.id === id), win = st.winner === id;
    const out = (st.winner && !win) || (!need.includes(id) && !cur && !win && st.rounds.length > 0 && !st.live.includes(id));
    const groups = mine.concat(cur ? [cur] : []).map((x, ri) => `<span class="dice" title="Total ${x.t}">${x.d.map((n, i) => die3(n, `rd-${key}-${ri + 1}-${id}-${i}`)).join('')}${x.d.length > 1 ? `<span class="note" style="margin:0 0 0 2px">= ${x.t}</span>` : ''}</span>`);
    let now = '';
    // Dice in the air: shown only until this round's saved roll arrives, so a roll never appears twice.
    if (rolling && pendAll[id] && !rollDocs.some(x => x.key === key && x.r === pendR && x.id === id)) now = `<span class="dice">${pendAll[id].map((n, i) => die3(n, `rl-${id}-${i}`)).join('')}</span>`;
    else if (need.includes(id)) now = `<span class="note">${st.round > 1 ? 'rolls again' : 'to roll'}</span>`;
    const parts = groups.concat(now ? [now] : []);
    return `<div class="rl ${win ? 'win' : ''} ${out ? 'out' : ''}"><b>${esc(nameOf(id))}${win ? ' <span class="tag live">highest!</span>' : ''}</b><span class="rres">${parts.join('<span class="arrow">→</span>') || '<span class="note">no roll yet</span>'}</span></div>`;
  }).join('');
  let btn = '';
  if (need.length && !rolling) {
    const what = st.dice > 1 ? `${st.dice} dice each` : need.length === ids.length ? 'everyone’s die' : `${need.map(id => esc(nameOf(id))).join(' & ')}`;
    btn = canAll ? `<button class="primary rollall" data-act="roll-all" data-v="${esc(key)}" ${busy ? 'disabled' : ''}>${st.round > 1 ? 'Tie! Roll again: ' + what : 'Roll ' + what}</button>`
      : `<p class="note pulse">Waiting for ${esc(waitFor || 'the host')} to roll…</p>`;
  }
  return `<div class="rolls">${rows}</div>${btn}`;
}
function lobbyView(g) {
  const host = T.isHost(g, W()), ss = lobbySeats(), meIn = ss.some(s => s.id === myId()), n = ss.length, mode = g.openMode || 'roll', st = openingState();
  const orderReady = mode === 'choose' || !!st.winner, ok = n >= 3 && orderReady, nameOf = id => (ss.find(s => s.id === id) || {}).name || '?';
  const canSeat = s => host || s.ctl === dev;
  const N = NM(g), sk = skinOf(g);
  let h = `<div class="grid2 skin-${sk}"><section class="panel lobby"><div class="lobbyhead"><h2>Table ${esc(g.id.toUpperCase())}</h2>${rxBtn(g)}</div><p class="sub">Hosted by ${esc(g.hostName || '?')}${host ? ' (you)' : ''}. The table is <b>open</b>: friends can join from their Tables list until the host launches the game.</p>
  <div class="steps"><span class="${n >= 3 ? 'done' : 'on'}">1 · Players ${n}/3+</span><span class="${n >= 3 && !orderReady ? 'on' : orderReady && n >= 3 ? 'done' : ''}">2 · Who goes first</span><span class="${ok ? 'on' : ''}">3 · Launch</span></div>
  <section class="ver"><h3>Version</h3><div class="seg" role="group" aria-label="Which version this table plays"><button class="${sk === 'original' ? 'on' : ''}" data-act="skin" data-v="original" ${canOriginal() ? '' : 'disabled'}>Original</button><button class="${sk === 'generic' ? 'on' : ''}" data-act="skin" data-v="generic" ${host || canOriginal() ? '' : 'disabled'}>Generic</button></div><p class="note" style="margin-top:0">${sk === 'original' ? `${PACK ? `Your group’s names: ${[N.f93, N.fill, N.bushed].map(esc).join(', ')}… on the navy table.` : 'The navy table. The group’s own names appear once the owner adds them.'}` : 'Plain names: Five Stack, Leftovers, Jackpot… on the green felt table. Same rules either way.'}${canOriginal() || sk === 'original' ? '' : isFriend() ? ' Join the table to switch it to Original.' : ' Original can be switched on by a player at the table who has it.'}</p></section>
  <section><h3>1. Players</h3><p class="note" style="margin-top:0">In clockwise order around the table${host ? '. Use Up/Down to match where people actually sit' : ''}.</p><ul class="seats">`;
  h += ss.map((s, i) => `<li><span><span class="nm">${i + 1}. ${esc(s.name)}${s.id === myId() ? ' (you)' : ''}</span><small>${s.kind === 'guest' || s.guest ? 'Guest' : 'Google account'}${s.ctl === dev ? ' · plays on this device' : ''}${s.id === (ss.find(x => x.ctl === g.hostDev) || {}).id ? ' · host' : ''}</small></span><span class="row">${host ? `<button class="small" data-act="up" data-v="${i}" ${i ? '' : 'disabled'} aria-label="Move ${esc(s.name)} up">Up</button><button class="small" data-act="down" data-v="${i}" ${i < n - 1 ? '' : 'disabled'} aria-label="Move ${esc(s.name)} down">Down</button>` : ''}${canSeat(s) && s.id !== myId() ? `<button class="small" data-act="unseat" data-v="${esc(s.id)}">Remove</button>` : ''}</span></li>`).join('') || '<li><span class="empty">Nobody seated yet.</span></li>';
  h += `</ul><div class="row">${meIn ? '<button data-act="leave">Leave the table</button>' : ident.kind === 'tv' ? '' : `<button class="primary" data-act="join">Join as ${esc(ident.name)}</button>`}${meIn || host ? `<button data-act="couch">${couchOpen ? 'Cancel' : 'Add a couch player'}</button>` : ''}</div>`;
  if (couchOpen) h += `<form data-form="gcouch" class="panel" style="margin-top:10px;background:var(--bg)"><h3 style="font-size:19px">Add a couch player</h3><p class="note" style="margin-top:0">Someone without their own device. They take their turns on this device. Same name (and PIN) as last time keeps their stats together.</p><label for="cg-name">Their name</label><input id="cg-name" maxlength="20"><label for="cg-pin">PIN <span class="note">(optional)</span></label><input id="cg-pin" type="password" inputmode="numeric" maxlength="4" autocomplete="off"><button class="primary" style="margin-top:10px" type="submit">Add to the table</button>${gflow && gflow.purpose === 'couch' ? sugView() : ''}</form>`;
  const around = whoIsOn().filter(r => r.g !== g.id); if (around.length) h += `<div class="around"><p class="note">Also has 10 Dice open:</p>${onlineRow(around, false)}</div>`;
  h += `</section><section><h3>2. Who goes first</h3><div class="seg" role="group" aria-label="How to decide who goes first"><button class="${mode === 'roll' ? 'on' : ''}" data-act="mode" data-v="roll" ${host ? '' : 'disabled'}>Roll for it</button><button class="${mode === 'choose' ? 'on' : ''}" data-act="mode" data-v="choose" ${host ? '' : 'disabled'}>We’ll choose</button></div>`;
  if (mode === 'choose') h += `<p class="note">The list above is the turn order: <b>${esc(ss[0] ? ss[0].name : '…')}</b> goes first, then down the list.${host ? ' Use Up/Down to change it.' : ''}</p>`;
  else {
    h += `<p class="note">${st.winner ? `<b>${esc(nameOf(st.winner))}</b> rolled highest and goes first. Order: ${(() => { const w = ss.findIndex(s => s.id === st.winner); return ss.slice(w).concat(ss.slice(0, w)).map(s => esc(s.name)).join(' → '); })()}.` : st.round > 1 ? `<b>Tie!</b> ${st.live.map(id => esc(nameOf(id))).join(' and ')} roll ${st.dice} dice. Highest total goes first.` : 'Everyone rolls one die; highest goes first, then play goes clockwise. Ties roll 2 dice, then 3.'}</p>`;
    h += n ? rollRows(ss.map(s => s.id), st, openKey(), nameOf, host, g.hostName) : '';
    if (host && st.rounds.length + (st.current || []).length) h += `<button class="small" style="margin-top:8px" data-act="reroll">Reset the rolls</button>`;
  }
  h += `</section><section><h3>3. Launch</h3>`;
  h += host ? `<button class="primary wide" data-act="launch" ${ok ? '' : 'disabled'}>Launch game</button><p class="note">${n < 3 ? `Need at least 3 players (${n} so far).` : !orderReady ? 'Finish rolling for who goes first, or switch to “We’ll choose”.' : 'Launching locks the table: nobody new can join after this.'}</p><div class="row" style="margin-top:10px"><button class="small" data-act="close">Close table</button></div>`
    : `<p class="note pulse">Waiting for ${esc(g.hostName || 'the host')} to launch the game.</p>`;
  return h + `</section></section><section class="panel"><h3>How a turn works</h3><p class="sub">Roll all 10 dice. They sort into rows by number; the first die of each number is its <b>anchor</b> and never moves. Then tap the outermost die of any row to roll it again, one at a time, until you hit a result. You can’t roll from the row your last die landed on.</p><p class="sub">${esc(N.f93)} (five of a kind) scores 0, ${esc(N.pentagon)} (all six on the first roll) scores 0, ${esc(N.twin)} scores −24, and ${esc(N.fill)} (filling your last empty row) scores the sum of your extra dice. ${esc(N.bushed)} wins the game on the spot (it scores nothing). Lowest total after 10 rounds wins; 100 points ends the game.</p></section></div>`;
}
const rowKeys = (f, n) => new Set(Array.from({length: n}, (_, k) => `b${f}-${k}`));
// What the finished hand scored and which dice made it.
function resultInfo(t) {
  const good = t.score <= 0, c = [0].concat(t.final || [0, 0, 0, 0, 0, 0]), keys = new Set();
  if (t.result === 'f93') rowKeys(t.num, c[t.num]).forEach(k => keys.add(k));
  else if (t.result === 'pentagon') T.F.forEach(f => keys.add(`b${f}-0`));
  else if (t.result === 'fill') { for (const f of T.F) for (let k = 1; k < c[f]; k++) keys.add(`b${f}-${k}`); }
  else for (const f of T.F) for (let k = 0; k < c[f]; k++) keys.add(`b${f}-${k}`);
  const N = NM(), chalk = chalky(G, t), title = chalk ? CHALK() + '!' : N[t.result] + (t.result === 'bushed' ? '!' : ''), gam = N.gamble === 'gamble' ? 'gamble' : N.gamble;
  const detail = t.result === 'f93' ? `Five ${t.num}s` + (t.num >= 5 ? (t.gamble ? (t.score < 0 ? ` · ${gam} paid off: ${t.gdice.join(' ')} has a repeat` : ` · ${gam} went bust: ${t.gdice.join(' ')} all different`) : ' · kept the safe 0') : ' · scores 0')
    : t.result === 'pentagon' ? 'All six numbers on the first roll · scores 0' : t.result === 'twin' ? 'Two each of five numbers in a row · −24'
    : chalk ? `${N.fill} with the top score: 6 6 6 5 · the most a turn can score`
    : t.result === 'fill' ? `Last empty row filled · the highlighted extras add up to ${t.score}` : 'Every number plus five of a kind · instant win';
  return {cls: good ? 'hl-good' : 'hl-neutral', good, keys, c, title, detail, score: t.result === 'bushed' ? 'WIN' : T.fmt(t.score)};
}
function otherView(g) {
  const host = T.isHost(g, W()), nameOf = id => (g.seats.find(s => s.id === id) || {}).name || '?';
  if (g.status === 'over') {
    const st = T.standings(g);
    return `<h2>Game over</h2><div class="winner big">${esc(g.seats[g.winner].name)} wins</div><p class="sub">${{bushed: `${NM(g).bushed}! Instant win`, cap: 'Someone reached 100', rounds: 'All 10 rounds played'}[g.endReason] || ''}${g.tiebreak ? ` · tie settled by a roll-off (${g.tiebreak.rounds.map(rd => rd.rolls.map(x => `${esc((g.seats.find(s => s.id === x.id) || {}).name || '?')} ${x.t}`).join(', ')).join(' → ')})` : ''}</p>
    <ol class="seats">${st.map((x, k) => `<li><span>${k + 1}. ${esc(x.name)}</span><span class="tot">${T.fmt(x.total)}</span></li>`).join('')}</ol>
    <div class="row">${g.rematch ? `<button class="primary" data-act="open" data-v="${esc(g.rematch)}">Go to the rematch table</button>` : host ? '<button class="primary" data-act="rematch">Rematch: new table, same players</button>' : ''}<button data-act="hub">Back to tables</button></div>`;
  }
  if (g.status === 'rolloff') {
    if (!g.ro) return `<h2>Zero-streak roll-off</h2><p class="sub">Everyone scored 0 in a row.</p><button class="primary" data-act="ro-start">Start the roll-off</button>`;
    const st = T.deriveRolls(g.seats.map(s => s.id), keyedRolls(g.ro.key), false);
    return `<div class="turnhead"><h2>Zero-streak roll-off</h2><span class="chip">Round ${g.round}</span></div><p class="sub">Everyone scored exactly 0 in a row. Everyone rolls one die at once${st.round > 1 ? ' (tied players roll again)' : ''}. Highest wins, and their highest earlier score becomes 0.</p>${rollRows(g.seats.map(s => s.id), st, g.ro.key, nameOf, canAllFor(g, g.ro), g.hostName)}${st.winner ? '<p class="okmsg pulse">Settling the roll-off…</p>' : ''}`;
  }
  if (g.status === 'tiebreak') {
    const ids = g.tb.players.map(p => g.seats[p].id), st = T.deriveRolls(ids, keyedRolls(g.tb.key), false);
    return `<div class="turnhead"><h2>Tie for the win!</h2></div><p class="sub">Same total and same best turn. Each tied player rolls one die, all at once; highest wins the game.</p>${rollRows(ids, st, g.tb.key, nameOf, canAllFor(g, g.tb), g.hostName)}`;
  }
  return '';
}


// The host rolls a roll-off for everyone. If the host is away, anyone at the table can after 20 seconds.
function canAllFor(g, stage) {
  if (T.isHost(g, W())) return true;
  if (!g.seats.some(s => T.controls(s, W()))) return false;
  const last = Math.max(Date.parse((stage && stage.at) || g.updatedAt || 0) || 0, ...rollDocs.filter(r => stage && r.key === stage.key).map(r => Date.parse(r.at) || 0));
  const wait = T.PASS_ANYONE_MS - (clock() - last);
  if (wait > 0) { clearTimeout(canAllFor.t); canAllFor.t = setTimeout(paintGame, wait + 60); return false; }
  return true;
}
// After a roll-off: who won, what everyone rolled, and which score was dropped. Play goes on when someone taps Continue.
const tableDevs = g => [...new Set(g.seats.map(s => s.ctl).filter(Boolean))].filter(u => TEST || u === uid || isHere(u));
function rolloffResult(g) {
  const r = g.rolloffs[g.roShow.i]; if (!r) return '';
  const w = g.seats[r.winner] || {}, tot = T.totals(g)[r.winner], nxt = g.status === 'playing' ? g.seats[g.turnIdx] : null;
  const mine = g.seats.some(s => T.controls(s, W())), acks = g.roShow.acks || [], seen = acks.includes(dev);
  const waitOn = tableDevs(g).filter(d => !acks.includes(d)).map(d => g.seats.filter(s => s.ctl === d).map(s => s.name).join(' & '));
  const left = T.PASS_ANYONE_MS - (clock() - (Date.parse(g.roShow.at) || 0));
  if (seen && left > 0) { clearTimeout(rolloffResult.t); rolloffResult.t = setTimeout(paintGame, left + 60); }
  // The same rows the roll-off was played in, so the card simply settles into its result.
  const ids = (r.rounds[0] || {rolls: []}).rolls.map(x => x.id), nameOf = id => (g.seats.find(s => s.id === id) || {}).name || '?';
  const st = {rounds: r.rounds || [], current: [], need: [], winner: w.id, live: []};
  const rows = rollRows(ids, st, r.key || 'ro', nameOf, false, '');
  const what = r.removed ? `<div class="mres roout"><div><h3>Their ${r.removed} is dropped</h3><p class="mdetail">${esc(w.name)}’s ${r.removed} from round ${r.fromRound} now counts as 0. Total ${T.fmt(tot + r.removed)} → ${T.fmt(tot)}.</p></div><em>${T.fmt(tot)}</em></div>`
    : `<p class="sub roout">${r.round === 1 ? 'Round 1 roll-off: bragging rights only, no score to drop.' : `${esc(w.name)} had no score above 0 to drop.`}</p>`;
  const label = nxt ? `Continue: ${esc(nxt.name)}’s turn` : g.status === 'over' ? 'See the final scores' : g.status === 'tiebreak' ? 'On to the tie-break' : 'Continue';
  return `<div class="modal wide center roflow" data-flow="ro-${esc(r.key || '')}"><div class="turnhead"><h2>${esc(w.name)} wins the ${esc(NM(g).rolloff === 'roll-off' ? 'roll-off' : NM(g).rolloff)}</h2><span class="chip">Round ${r.round}</span></div>
  <p class="sub">Highest die wins${(r.rounds || []).length > 1 ? ', after a tie' : ''}.</p>${rows}${what}
  <div class="roacts">${mine && !seen ? `<button class="btn primary big" data-act="ro-ok">Got it</button><p class="note">${label.replace('Continue: ', 'Next: ')} once everyone has seen this.</p>`
    : `<p class="note pulse">Waiting for ${esc(waitOn.join(', ') || 'the table')} to tap Got it…</p>${(seen || T.isHost(g, W())) && left <= 0 ? `<button class="btn" data-act="ro-force">${label} now</button>` : ''}`}</div></div>`;
}
function sheetView(g) {
  const z = T.zeroed(g), t = T.totals(g), b = T.bests(g), on = g.status === 'playing';
  const cell = (p, r) => { const i = g.turns.findIndex(x => x.p === p && x.round === r); if (i < 0) return `<td class="${on && r === g.round && p === g.turnIdx ? 'cur' : ''}"></td>`; const tn = g.turns[i];
    return `<td>${z.has(i) ? `<s>${T.fmt(tn.score)}</s>` : ''}<span class="s">${T.fmt(z.has(i) ? 0 : tn.score)}</span><small>${tname(g, tn)}${tn.gamble ? ' · ' + (NM(g).gamble === 'gamble' ? 'gamble' : 'ride') : ''}</small></td>`; };
  return `<div class="scroll"><table><thead><tr><th>Round</th>${g.seats.map((s, p) => `<th class="${on && p === g.turnIdx ? 'now' : ''}">${esc(s.name)}</th>`).join('')}</tr></thead><tbody>${Array.from({length: T.ROUNDS}, (_, k) => `<tr><td>${k + 1}</td>${g.seats.map((_, p) => cell(p, k + 1)).join('')}</tr>`).join('')}</tbody><tfoot><tr><td>Total</td>${t.map(v => `<td><span class="s">${T.fmt(v)}</span></td>`).join('')}</tr><tr><td>Best turn</td>${b.map(v => `<td>${v === null ? '' : T.fmt(v)}</td>`).join('')}</tr></tfoot></table></div>`;
}
function gameStats(g) {
  const rows = g.seats.map((s, p) => { const ts = g.turns.filter(t => t.p === p), c = k => ts.filter(t => t.result === k).length, gam = ts.filter(t => t.gamble), sv = ts.filter(t => t.result === 'fill');
    return `<tr><td>${esc(s.name)}</td><td>${c('pentagon')}</td><td>${c('f93')}</td><td>${gam.length ? `${gam.filter(t => t.score < 0).length}/${gam.length}` : '–'}</td><td>${sv.length ? `${sv.length} (avg ${(sv.reduce((a, t) => a + t.score, 0) / sv.length).toFixed(1)})` : '–'}</td><td>${c('twin') || '–'}</td><td>${ts.reduce((a, t) => a + (t.moves || []).length, 0)}</td></tr>`; }).join('');
  return `<h3 style="font-size:20px;margin:18px 0 6px">This game</h3><div class="scroll"><table><thead><tr><th>Player</th>${['pentagon', 'f93'].map(k => `<th>${esc(abbr(g, k))}</th>`).join('')}<th>Gambles won</th>${['fill', 'twin'].map(k => `<th>${esc(abbr(g, k))}</th>`).join('')}<th>Die rolls</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}
// Whose turn it is, for the highlight: the player rolling, or the one who just finished and hasn't passed the dice yet.
const holder = g => (g.status !== 'playing' ? -1 : g.awaitPass ? (g.turns[g.awaitPass.i] || {}).p : g.turnIdx);
function scoreboardView(g) {
  // Listed in play order so you can see who's up and who's next; place in the standings is a badge.
  const st = T.standings(g), rank = {}, lead = st[0].total, on = g.status === 'playing', n = g.seats.length;
  st.forEach((x, k) => { rank[x.p] = k + 1; });
  const tot = T.totals(g), upIdx = holder(g), nextIdx = !on ? -1 : g.awaitPass ? g.turnIdx : (g.turnIdx + 1) % n;
  const last = p => { for (let i = g.turns.length - 1; i >= 0; i--) if (g.turns[i].p === p) return g.turns[i]; return null; };
  let h = `<ol class="seats board-list">`;
  h += g.seats.map((s, p) => { const l = last(p), up = p === upIdx, nx = p === nextIdx && n > 1;
    return `<li class="${up ? 'up' : ''}"><span><span class="nm">${esc(s.name)}</span>${T.controls(s, W()) ? ' <i class="me" title="Plays on this device"></i>' : ''}${up ? ' <span class="tag live">up now</span>' : nx ? ' <span class="tag">next</span>' : ''}<small>${l ? `Last: ${tname(g, l)} ${l.result === 'bushed' ? '· instant win' : T.fmt(l.score)}` : 'No turns yet'}${rank[p] > 1 ? ` · ${tot[p] - lead} behind` : n > 1 ? ' · leading' : ''}</small></span><span class="sc"><span class="place">${ord(rank[p])}</span><span class="tot">${T.fmt(tot[p])}</span></span></li>`; }).join('');
  h += '</ol>';
  h += `<button class="wide" style="margin-top:10px" data-act="board" aria-expanded="${boardOpen}">${boardOpen ? 'Hide score sheet' : 'Score sheet and game stats'}</button>`;
  if (boardOpen) h += `<div class="sheetbox">${sheetView(g)}${gameStats(g)}</div>`;
  return h;
}
function logView(g) {
  const items = (g.log || []).slice().reverse();
  return `<ol class="log">${items.length ? items.map(e => `<li class="k-${esc(e.k)}"><i>R${e.round}</i><span>${esc(T.told(e.text, g))}</span></li>`).join('') : `<li><i></i><span>${esc(T.told(g.note, g) || 'Nothing yet.')}</span></li>`}</ol>`;
}

/* ---------- game screen: a fixed table in the middle, everything else on the edges ---------- */
let dt = null, sideOpen = false, menuOpen = false;
const GAME_ST = ['playing', 'rolloff', 'tiebreak', 'over'];
const setHTML = (el, h) => { if (el && el.__h !== h) { el.__h = h; el.innerHTML = h; } };
/* Update a part of the page in place: only what changed is touched, so an open card never closes and
   reopens, rolling dice keep rolling, and buttons don't flicker. Dice are matched by their data-k. */
function morphKids(a, b) {
  const an = [...a.childNodes], bn = [...b.childNodes];
  bn.forEach((n, i) => {
    const o = an[i];
    if (!o) { a.appendChild(n); return; }
    const sameEl = o.nodeType === n.nodeType && o.nodeName === n.nodeName && (o.nodeType !== 1 || (o.getAttribute('data-k') || '') === (n.getAttribute('data-k') || ''));
    if (!sameEl) { a.replaceChild(n, o); return; }
    if (o.nodeType !== 1) { if (o.nodeValue !== n.nodeValue) o.nodeValue = n.nodeValue; return; }
    if (o.getAttribute('data-k') && o.classList.contains('rolling') && n.classList.contains('rolling')) return; // let it finish its roll
    for (const at of [...o.attributes]) if (!n.hasAttribute(at.name)) o.removeAttribute(at.name);
    for (const at of [...n.attributes]) if (o.getAttribute(at.name) !== at.value) o.setAttribute(at.name, at.value);
    morphKids(o, n);
  });
  for (let i = an.length - 1; i >= bn.length; i--) if (an[i].parentNode === a) a.removeChild(an[i]);
}
function morphHTML(el, h) {
  if (!el || el.__h === h) return; el.__h = h;
  const t = document.createElement('template'); t.innerHTML = h; morphKids(el, t.content);
}
// Cards that are steps of one flow (the same data-flow) update in place; a different card replaces it.
function setModal(el, h) {
  if (!el || el.__h === h) return;
  const cur = el.firstElementChild, m = h.match(/data-flow="([^"]+)"/);
  if (cur && m && cur.getAttribute('data-flow') === m[1]) return morphHTML(el, h);
  setHTML(el, h);
}
const ord = n => n + (['st', 'nd', 'rd'][((n + 90) % 100 - 10) % 10 - 1] || 'th');
// Replays a turn so every die keeps its identity: where each one sits after the first roll and every single-die roll.
function diceFrom(first, moves) {
  const d = (first || []).map((f, i) => ({id: i, face: f, lane: f, slot: 0})), cnt = [0, 0, 0, 0, 0, 0, 0];
  d.forEach(x => { x.slot = cnt[x.lane]++; });
  for (const m of moves || []) {
    const from = Math.floor(m / 10), to = m % 10, die = d.filter(x => x.lane === from).sort((a, b) => b.slot - a.slot)[0];
    if (!die) continue; die.slot = d.filter(x => x.lane === to && x !== die).length; die.lane = to; die.face = to; d.lastId = die.id;
  }
  return d;
}
function hlFor(t, dice) {
  const ids = new Set();
  dice.forEach(x => { if (t.result === 'f93' ? x.lane === t.num : t.result === 'pentagon' ? x.slot === 0 : t.result === 'fill' ? x.slot > 0 : true) ids.add(x.id); });
  return {cls: t.score <= 0 ? 'hl-good' : 'hl-neutral', gcls: t.gamble ? (t.score < 0 ? 'hl-good' : 'hl-neutral') : null, ids, dim: true};
}
function tableState(g) {
  if (g.awaitPass && g.turns[g.awaitPass.i]) {
    const i = g.awaitPass.i, t = g.turns[i], d = diceFrom(t.first, t.moves);
    return {key: g.id + ':' + i, dice: d, moveN: (t.moves || []).length, lastId: d.lastId, hl: hlFor(t, d), gamble: t.gamble && t.gdice ? {key: g.id + ':g' + i, faces: t.gdice} : null};
  }
  if (g.status === 'playing' && g.cur) {
    const c = g.cur, d = diceFrom(c.first, c.moves), can = T.canAct(g, W()) && !c.decide;
    return {key: g.id + ':' + g.turns.length, dice: d, moveN: c.moves.length, lastId: d.lastId, blocked: c.blocked, pick: can ? new Set(T.F.filter(f => c.c[f] >= 2 && c.blocked !== f)) : null,
      hl: c.decide ? {cls: 'hl-good', ids: new Set(d.filter(x => x.lane === c.decide).map(x => x.id)), dim: false} : null};
  }
  return {key: g.id + ':idle:' + g.turns.length, dice: null};
}
const VER = 'v' + document.documentElement.dataset.version;
function renderGame() {
  const g = G;
  if (!app.querySelector(`.gscreen[data-gid="${g.id}"].skin-${skinOf(g)}`)) {
    if (dt) { dt.destroy(); dt = null; }
    app.__key = ''; app.__h = '';
    app.innerHTML = `<div class="gscreen skin-${skinOf(g)}" data-gid="${esc(g.id)}"><div id="g-top" class="gtop"></div><div id="g-err"></div><div class="gbody"><div class="gmain"><div id="g-strip" class="strip"></div><div class="tablewrap"><div id="felt"></div><span class="ver">${VER}</span><div id="g-pill" class="pill"></div><div id="g-robar" class="robar" role="status"></div><div id="g-modal" class="mlayer"></div></div></div><aside id="g-side" class="gside" aria-label="Scoreboard and game log"></aside></div><div id="g-test"></div></div>`;
    dt = DiceTable($('felt'), {onPick: f => act('move', String(f)), onIdle: () => paintGame(), instant: quiet, canDrag: () => TEST, onDrop: (from, to) => { FORCE.length = 0; FORCE.push(to); act('move', String(from)); FORCE.length = 0; }});
  }
  dt.show(tableState(g));
  paintGame();
}
let paintTimer = null;
// Sounds: a chime when your turn opens, and a heartbeat through a final round that's still up for grabs.
const dinged = new Set();
const loadClips = () => { if (PACK && window.TDSound) Object.entries(PACK.clips || {}).forEach(([k, b64]) => TDSound.load(k, 'data:audio/mpeg;base64,' + b64)); };
function cues(g, m) {
  const S = window.TDSound; if (!S) return;
  if (skinOf(g) === 'original') { loadClips(); }
  const seat = g.seats[g.turnIdx];
  if (g.status === 'playing' && seat && T.controls(seat, W()) && m && m.includes('modal next') && !g.cur) {
    const k = g.id + ':' + g.turns.length + ':' + (g.undos || []).length;
    if (!dinged.has(k)) { dinged.add(k); S.ding(() => !!G && G.id + ':' + G.turns.length + ':' + (G.undos || []).length === k && !G.cur); }
  }
  const c = contest(g);
  S.heart(!!c, c && c.last ? 76 : 62);
}
// Final round: can someone other than the leader still finish on top? (The instant win aside.)
// One turn can swing a score by up to 24 either way: −24 from the run or a 6-6-6-6 gamble, +24 from leftovers.
function contest(g) {
  if (g.status === 'tiebreak') return {last: true};
  if ((g.status !== 'playing' && g.status !== 'rolloff') || g.round < T.ROUNDS) return null;
  if (g.awaitPass && (g.turns[g.awaitPass.i] || {}).round < T.ROUNDS) return null; // starts once round 10 actually begins
  const tot = T.totals(g), done = new Set(g.turns.filter(t => t.round === g.round).map(t => t.p));
  const left = g.seats.map((_, p) => !done.has(p)), lead = tot.indexOf(Math.min(...tot));
  const worst = tot[lead] + (left[lead] ? 24 : 0);
  const live = g.seats.some((_, p) => p !== lead && tot[p] - (left[p] ? 24 : 0) <= worst);
  return live ? {last: left.filter(Boolean).length <= 1} : null;
}
/* ---------- test table (admin only, never saved) ---------- */
let testOpen = false, testNext = null, testKey = 'random', testGamble = 'random', testPlayers = 3;
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
// Ready-made 10-dice rolls. The "1 roll away" ones are finished by dragging a glowing die onto the named row.
const TPRE = {
  bushed: {k: 'bushed', d: [1, 2, 3, 4, 5, 6, 3, 3, 3, 3]},
  twin: {k: 'twin', d: [1, 1, 2, 2, 3, 3, 4, 4, 5, 5]},
  f93: {k: 'f93', x: 'in 3s', d: [3, 3, 3, 3, 3, 1, 2, 6, 6, 4]},
  f93g: {k: 'f93', x: 'in 6s (gamble)', d: [6, 6, 6, 6, 6, 1, 2, 3, 3, 4]},
  pentagon: {k: 'pentagon', d: [1, 2, 3, 4, 5, 6, 2, 4, 4, 6]},
  two5: {l: 'Two five-of-a-kinds', d: [2, 2, 2, 2, 2, 6, 6, 6, 6, 6]},
  seven5: {l: 'Seven 5s (6-dice gamble)', d: [5, 5, 5, 5, 5, 5, 5, 1, 2, 3]},
  setFill: {k: 'fill', x: '1 roll away: drag a 4 onto row 5', d: [1, 1, 2, 2, 3, 3, 4, 6, 4, 4]},
  setTwin: {k: 'twin', x: '1 roll away: drag a 4 onto row 5', d: [1, 1, 2, 2, 3, 3, 4, 4, 4, 5]},
  setF93: {k: 'f93', x: '1 roll away: drag a 4 or 5 onto row 3', d: [3, 3, 3, 3, 1, 2, 4, 4, 5, 5]},
  setGamble: {k: 'f93', x: 'in 6s, 1 roll away: drag a 3 or 4 onto row 6', d: [6, 6, 6, 6, 1, 2, 3, 3, 4, 4]},
  set23: {k: 'fill', o: true, x: '23, 1 roll away: drag the extra 2 onto row 1', d: [6, 6, 6, 6, 5, 5, 4, 3, 2, 2]}
};
const tLabel = (key, g) => { const p = TPRE[key]; if (!p) return 'Random'; return p.l || ((p.o && CHALK() && skinOf(g) === 'original' ? CHALK() : NM(g)[p.k]) + (p.x ? ' · ' + p.x : '')); };
function testSeats(n) {
  return Array.from({length: n}, (_, i) => ({id: 'test-' + i, name: i ? `Test ${['A', 'B', 'C', 'D', 'E'][i - 1]}` : (ident && ident.name) || 'You', ctl: dev, kind: 'guest', guest: true}));
}
function testGame(n, skin) {
  const g = T.newGame('test', uid, (ident && ident.name) || 'You', dev, skin);
  T.launch(g, testSeats(n), 'choose'); g.test = true; g.v = 1; return g;
}
// Play one turn instantly with chosen dice: a 10-dice roll, then [fromRow, landsOn] single rolls.
function scripted(g, first, moves = []) {
  FORCE.length = 0; FORCE.push(...first); T.roll10(g);
  for (const [from, to] of moves) { if (!g.cur) break; FORCE.length = 0; FORCE.push(to); T.move(g, from); }
  if (g.cur && g.cur.decide) T.decide(g, false);
  FORCE.length = 0; T.pass(g); T.ackRolloff(g);
}
const ZERO = [1, 2, 3, 4, 5, 6, 2, 4, 4, 6], TEN = [[1, 1, 2, 2, 3, 3, 4, 6, 4, 4], [[4, 5]]]; // 0 on the first roll · 10 points of leftovers
function testJump(kind) {
  const skin = skinOf(G), n = kind === 'fresh4' ? 4 : testPlayers, g = testGame(n, skin);
  testPlayers = n;
  if (kind === 'line') { for (let i = 0; i < n - 1; i++) scripted(g, ZERO); } // everyone but the last player scored 0
  if (kind === 'cap') { for (let r = 0; r < 8; r++) g.seats.forEach((_, p) => (p === 0 ? scripted(g, TEN[0], TEN[1]) : scripted(g, ZERO))); } // the first player sits at 80
  if (kind === 'close' || kind === 'runaway') {
    // Nine rounds of 0s and 10s. Close: totals end up 20–40 apart at most. Runaway: the leader is out of reach.
    const tens = kind === 'close' ? [2, 3, 4, 3, 2] : [0, 8, 8, 8, 8];
    const left = g.seats.map((_, p) => tens[p] || 0);
    while (g.round < T.ROUNDS && g.status === 'playing') {
      const p = g.turnIdx, roundsLeft = T.ROUNDS - g.round;
      const wantTen = left[p] > roundsLeft - 1 || (left[p] > 0 && Math.random() < left[p] / roundsLeft) || T.zeroStreak(g) >= g.seats.length - 1;
      if (wantTen) { left[p] = Math.max(0, left[p] - 1); scripted(g, TEN[0], TEN[1]); } else scripted(g, ZERO);
    }
  }
  g.log.push({k: 'start', round: g.round, text: 'Test table: nothing here is saved.', at: iso()});
  return g;
}
function openTest() {
  closeTable(); TEST = true; gid = 'test'; rollDocs = []; testKey = 'random'; testNext = null;
  G = testGame(testPlayers, store.get('td-skin') || 'original');
  G.log.push({k: 'start', round: 1, text: 'Test table: nothing here is saved.', at: iso()});
}
function testPanel(g) {
  const chip = (act, v, on, label) => `<button class="tchip ${on ? 'on' : ''}" data-act="${act}" data-v="${v}" aria-pressed="${on}">${esc(label)}</button>`;
  const faces = testNext || null, rows = [6, 5, 4, 3, 2, 1].map(f => {
    const idx = faces ? faces.map((x, i) => x === f ? i : -1).filter(i => i >= 0) : [];
    return `<div class="trow" data-f="${f}"><b>${f}</b><span class="tdice">${idx.map(i => `<span class="tdie2" data-i="${i}" title="Drag to another row">${f}</span>`).join('')}</span></div>`;
  }).join('');
  return `<button class="tfab" data-act="tpanel" aria-expanded="${testOpen}">Test tools</button>
  <aside class="tpanel ${testOpen ? 'open' : ''}" aria-label="Test tools">
    <div class="sidehead"><h2>Test table</h2><button class="ghost" data-act="tpanel">Close</button></div>
    <p class="note">Only on this device. Nothing is saved, and it never counts toward stats. Every seat is yours.</p>
    <h3>Version</h3><div class="seg">${chip('tskin', 'original', skinOf(g) === 'original', 'Original')}${chip('tskin', 'generic', skinOf(g) === 'generic', 'Generic')}</div>
    <h3>Next 10-dice roll</h3>
    <div class="tchips">${chip('tfirst', 'random', !testNext, 'Random')}${Object.keys(TPRE).map(k => chip('tfirst', k, testKey === k && !!testNext, tLabel(k, g))).join('')}</div>
    ${faces ? `<div class="tboard" id="tboard">${rows}</div><p class="note">Drag dice between rows to build any hand. Used on the next 10-dice roll, then it goes back to random.</p>` : '<p class="note">Pick a hand above to see and edit it here.</p>'}
    <h3>Single-die rolls</h3><p class="note">On the table, drag a glowing die onto any row and it lands there. Tap it to roll it for real.</p>
    <h3>${esc(NM(g).gamble === 'gamble' ? 'Gamble' : NM(g).gamble)} dice</h3><div class="seg">${chip('tgamble', 'random', testGamble === 'random', 'Random')}${chip('tgamble', 'win', testGamble === 'win', 'Repeat (pays off)')}${chip('tgamble', 'bust', testGamble === 'bust', 'All different (bust)')}</div>
    <h3>Jump to</h3><div class="tchips">
      <button class="tchip" data-act="tjump" data-v="fresh">New game · ${testPlayers} players</button>
      <button class="tchip" data-act="tjump" data-v="fresh4">New game · 4 players</button>
      <button class="tchip" data-act="tjump" data-v="line">${esc(NM(g).rolloff === 'roll-off' ? 'Roll-off' : NM(g).rolloff)} on the line</button>
      <button class="tchip" data-act="tjump" data-v="close">Final round, close (heartbeat)</button>
      <button class="tchip" data-act="tjump" data-v="runaway">Final round, runaway leader</button>
      <button class="tchip" data-act="tjump" data-v="cap">${esc(NM(g).cap === 'Bust' ? 'Bust' : '100 cap')} on the line</button></div>
    <p class="note">For a roll-off: jump to “on the line”, then pick ${esc(NM(g).pentagon)} for the last player.</p>
    <h3>Effects and sounds</h3><div class="tchips"><button class="tchip" data-act="tfx" data-v="twin">${esc(NM(g).twin)} effect</button><button class="tchip" data-act="tfx" data-v="ding">Turn chime</button><button class="tchip" data-act="tfx" data-v="dice">Dice clacks</button>${skinOf(g) === 'original' && PACK ? `<button class="tchip" data-act="tfx" data-v="bush">${esc(NM(g).bushed)} quote</button><button class="tchip" data-act="tfx" data-v="chalk">${esc(CHALK())} effect</button>` : ''}</div>
  </aside>`;
}
// Drag the little dice in the test panel between rows to build a hand.
let tdrag = null;
addEventListener('pointerdown', ev => {
  const el = ev.target.closest && ev.target.closest('.tdie2'); if (!el || !testNext) return;
  ev.preventDefault(); const r = el.getBoundingClientRect();
  const ghost = el.cloneNode(true); ghost.classList.add('ghost2'); ghost.style.cssText = `left:${r.left}px;top:${r.top}px`; document.body.appendChild(ghost);
  tdrag = {i: +el.dataset.i, ghost, dx: ev.clientX - r.left, dy: ev.clientY - r.top, id: ev.pointerId}; el.classList.add('lifted');
});
addEventListener('pointermove', ev => {
  if (!tdrag || ev.pointerId !== tdrag.id) return; ev.preventDefault();
  tdrag.ghost.style.left = (ev.clientX - tdrag.dx) + 'px'; tdrag.ghost.style.top = (ev.clientY - tdrag.dy) + 'px';
  const under = document.elementFromPoint(ev.clientX, ev.clientY), row = under && under.closest('.trow');
  document.querySelectorAll('.trow').forEach(x => x.classList.toggle('over', x === row));
}, {passive: false});
const tEnd = ev => {
  if (!tdrag || ev.pointerId !== tdrag.id) return;
  const d = tdrag; tdrag = null; d.ghost.remove();
  const under = document.elementFromPoint(ev.clientX, ev.clientY), row = under && under.closest('.trow');
  if (row && testNext) { testNext = testNext.slice(); testNext[d.i] = +row.dataset.f; testKey = 'custom'; }
  paintGame();
};
addEventListener('pointerup', tEnd); addEventListener('pointercancel', tEnd);
// While dice are still in the air or sliding into place, everything around the table keeps showing the game
// as it was before the roll: scores, the zero streak, the round, the scoreboard and log, banners and sounds.
// It all catches up the moment the dice settle, so nothing gives away a result before you see it land.
let shownG = null;
function paintGame() {
  const live = G; if (!live || !$('g-top') || !dt) return;
  clearTimeout(paintTimer); const moving = dt.busy(); if (moving) paintTimer = setTimeout(paintGame, 180); // safety net: look again once the dice stop
  if (!moving || !shownG || shownG.id !== live.id) shownG = live;
  const g = shownG;
  setHTML($('g-top'), topBar(g));
  setHTML($('g-err'), net && !net.online && !TEST ? '<p class="err" role="status">No signal. Reconnecting… Your last move is safe and goes through when you’re back.</p>' : hostAway(live) && seatedHere(live) && live.status !== 'over' ? `<p class="okmsg away">${esc(live.hostName)}, the host, has been away for a bit. <button class="small" data-act="takeover">Take over as host</button></p>` : err ? `<p class="err" role="alert">${esc(err)}</p>` : msg ? `<p class="okmsg">${esc(msg)}</p>` : '');
  setHTML($('g-strip'), strip(g)); $('g-strip').classList.toggle('many', g.seats.length > 4); setHTML($('g-pill'), pill(live)); const rb = robar(g); if (rb) setHTML($('g-robar'), rb); $('g-robar').classList.toggle('on', !!rb); // the banner keeps its text while it fades out
  setHTML($('g-side'), side(g));
  const m = modal(live); setModal($('g-modal'), m); $('g-modal').className = 'mlayer' + (m ? ' on' : '') + (m.includes('modal next') ? ' dim' : '');
  cues(g, m);
  setHTML($('g-test'), TEST ? testPanel(g) : '');
  $('g-pill').classList.toggle('on', !!$('g-pill').__h);
  $('g-side').classList.toggle('open', sideOpen);
  if (document.body.classList.contains('kbmode')) applySel();
}
const SPK = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/>';
const SPK_ON = SPK + '<path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
const SPK_OFF = SPK + '<path d="M16.5 9.5l5 5m0-5l-5 5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
const sndOn = () => !!(window.TDSound && TDSound.isOn()), sndLabel = () => (sndOn() ? 'Sound on, tap to mute' : 'Sound off, tap to turn on');
// The page header has a speaker button too, for everywhere outside a game. Both show the same setting.
function paintSound() { const b = $('snd'); b.innerHTML = sndOn() ? SPK_ON : SPK_OFF; b.setAttribute('aria-pressed', sndOn()); b.setAttribute('aria-label', sndLabel()); b.title = sndOn() ? 'Mute' : 'Turn sound on'; if ($('g-top') && G) paintGame(); }
addEventListener('td-sound', paintSound); paintSound();
function topBar(g) {
  const host = T.isHost(g, W()), last = g.turns[g.turns.length - 1], r = Math.min(g.round, T.ROUNDS);
  const dots = Array.from({length: T.ROUNDS}, (_, k) => `<i class="${g.status === 'over' || k + 1 < r ? 'done' : k + 1 === r ? 'now' : ''}"></i>`).join('');
  return `<div class="gt-left"><button class="ghost backbtn" data-act="hub" aria-label="Back to tables">‹</button><span class="code">Table ${esc(g.id.toUpperCase())}</span><span class="rounds"><b>${g.status === 'over' ? 'Final' : `Round ${r} of ${T.ROUNDS}`}</b><span class="dots" aria-hidden="true">${dots}</span></span></div>
  <div class="gt-right">${g.status !== 'over' && (seatedHere(g) || host) ? `<span class="menuwrap"><button class="ghost" data-act="menu" aria-expanded="${menuOpen}">${host ? 'Host<span class="lg"> tools</span>' : 'Menu'}</button>${menuOpen ? `<span class="menu">${host && last && last.before ? `<button data-act="undo">Undo ${esc((g.seats[last.p] || {}).name)}’s last turn</button>` : ''}${hostAway(g) ? '<button data-act="takeover">Take over as host</button>' : ''}<button data-act="leavegame">Leave game</button>${matchMedia('(prefers-reduced-motion: reduce)').matches ? `<button data-act="still">${document.documentElement.classList.contains('still') ? 'Show dice rolling' : 'Stop dice rolling'}</button>` : ''}${host || hostAway(g) ? '<button data-act="close">End game for everyone</button>' : ''}</span>` : ''}</span>` : ''}${rxBtn(g)}<button class="ghost sndbtn" data-act="sound" aria-pressed="${sndOn()}" aria-label="${sndLabel()}">${sndOn() ? SPK_ON : SPK_OFF}</button><button class="ghost sidebtn" data-act="side" aria-expanded="${sideOpen}">Scores<span class="lg"> &amp; log</span></button></div>`;
}
function strip(g) {
  const t = T.totals(g), st = T.standings(g), rank = {}, n = g.seats.length; st.forEach((x, k) => { rank[x.p] = k + 1; });
  // During play each chip says where that player is in the turn order; once the game is over it shows their place.
  const justWent = g.awaitPass ? (g.turns[g.awaitPass.i] || {}).p : -1;
  const when = p => {
    if (g.status !== 'playing') return ord(rank[p]);
    if (p === justWent) return 'Just rolled';
    const k = (p - g.turnIdx + n) % n;
    return k === 0 ? (g.awaitPass ? 'Up next' : 'Up now') : k === 1 && !g.awaitPass ? 'Up next' : `${ord(k + 1 + (g.awaitPass ? 1 : 0))} up`;
  };
  const risk = capRisk(g) != null && !g.awaitPass ? g.turnIdx : -1;
  return g.seats.map((s, p) => `<div class="pchip ${p === holder(g) ? 'up' : ''} ${p === risk ? 'risk' : ''}" ${p === risk ? 'title="Could reach 100 this turn"' : ''}><span class="nm">${esc(s.name)}${T.controls(s, W()) ? ' <i class="me" title="Plays on this device"></i>' : ''}</span><b>${T.fmt(t[p])}</b><small>${when(p)}${!TEST && g.status !== 'over' && s.ctl && !isHere(s.ctl) ? ' · away' : ''}</small></div>`).join('')
    + (g.status === 'playing' ? `<div class="streak ${onLine(g) ? 'hot' : ''}" title="Every player scoring exactly 0 in a row triggers a roll-off">Zero streak <b>${T.zeroStreak(g)}/${g.seats.length}</b></div>` : '');
}
// One more 0 and everyone rolls off.
const onLine = g => g.status === 'playing' && g.seats.length > 1 && T.zeroStreak(g) === g.seats.length - 1;
// Shown while the player is about to start and through their opening 10-dice roll; it fades once those dice settle.
// The most one turn can add is 24 (leftovers of 6+6+6+6), so at 76 or more a player could end the game this turn.
const capRisk = g => { if (g.status !== 'playing') return null; const t = T.totals(g)[g.turnIdx]; return t != null && t + 24 >= T.CAP && t < T.CAP ? t : null; };
function robar(g) {
  if (g.status !== 'playing' || g.awaitPass || g.cur || g.roShow) return '';
  const s = g.seats[g.turnIdx] || {}, N = NM(g), who = esc(s.name || 'the next player'), parts = [];
  const risk = capRisk(g);
  if (risk != null) {
    const st = T.standings(g), lead = st[0] && st[0].p !== g.turnIdx ? g.seats[st[0].p].name : null;
    parts.push(`<b>${N.cap === 'Bust' ? 'Bust on the line' : '100 cap on the line'}</b><span>${who} is at ${risk}. Scoring ${T.CAP - risk} or more this turn ends the game${lead ? `, and ${esc(lead)} would win` : ''}.</span>`);
  }
  if (onLine(g)) parts.push(`<b>${esc(N.rolloff === 'roll-off' ? 'Roll-off' : N.rolloff)} on the line</b><span>${g.seats.length - 1} zeros in a row. If ${who} scores 0, everyone rolls off.</span>`);
  return parts.join('<i class="sep"></i>');
}
function pill(g) {
  if (g.status !== 'playing' || g.awaitPass || !g.cur || g.cur.decide || (dt && dt.busy())) return '';
  const c = g.cur, can = T.canAct(g, W());
  return can ? `Tap a glowing die to roll it${c.blocked ? ` · row ${c.blocked} is blocked` : ''}` : `${esc(g.seats[g.turnIdx].name)} is rolling…`;
}
function modal(g) {
  const busy = dt && dt.busy();
  if (g.awaitPass && g.turns[g.awaitPass.i]) return busy ? '' : reviewModal(g);
  if (busy) return '';
  if (g.roShow) return rolloffResult(g);
  if (g.status === 'rolloff') return `<div class="modal wide center roflow" data-flow="ro-${esc((g.ro && g.ro.key) || '')}">${otherView(g)}</div>`;
  if (g.status === 'tiebreak') return `<div class="modal wide center roflow" data-flow="tb-${esc(g.tb.key)}">${otherView(g)}</div>`;
  if (g.status === 'over') return `<div class="modal wide center" data-flow="over">${otherView(g)}</div>`;
  if (g.status === 'playing' && !g.cur) return nextModal(g);
  if (g.status === 'playing' && g.cur && g.cur.decide) return decideModal(g);
  return '';
}
function reviewModal(g) {
  const t = g.turns[g.awaitPass.i], s = g.seats[t.p] || {}, ri = resultInfo(t), can = T.canPass(g, W()), you = T.controls(s, W()) && s.id === myId();
  const nxt = g.status === 'playing' ? g.seats[g.turnIdx] : null;
  const label = g.status === 'over' ? 'See the final scores' : g.status === 'rolloff' ? 'On to the roll-off' : g.status === 'tiebreak' ? 'On to the tie-break' : `Pass the dice to ${esc(nxt.name)}`;
  const wait = T.PASS_ANYONE_MS - (clock() - Date.parse(g.awaitPass.at)); if (!can && wait > 0) setTimeout(paintGame, wait + 60);
  const d = diceFrom(t.first, t.moves), hl = hlFor(t, d), scoring = d.filter(x => hl.ids.has(x.id)).sort((a, b) => b.lane - a.lane || a.slot - b.slot);
  return `<div class="modal review ${ri.good ? 'good' : 'neutral'}"><div class="kicker">Round ${t.round} · ${esc(s.name)}${you ? ' (you)' : ''}</div><div class="mres"><div><h3>${esc(ri.title)}</h3></div><em>${ri.score}</em></div><p class="mdetail">${esc(ri.detail)}</p>
  <div class="mdice">${scoring.map(x => die(x.face, ri.cls)).join('')}${t.gamble && t.gdice ? `<span class="note">gamble</span>${t.gdice.map(n => die(n, hl.gcls)).join('')}` : ''}</div>
  ${can ? `<button class="btn primary big wide" data-act="pass">${label} →</button>` : `<p class="note pulse">Waiting for ${esc(s.name)} to pass the dice…</p>`}</div>`;
}
function nextModal(g) {
  const seat = g.seats[g.turnIdx], here = T.controls(seat, W()), you = here && seat.id === myId(), can = T.canAct(g, W()), tot = T.totals(g)[g.turnIdx], place = T.standings(g).findIndex(x => x.p === g.turnIdx) + 1, first = !g.turns.length;
  return `<div class="modal next center"><div class="kicker">${first ? 'Game on' : `Round ${g.round} of ${T.ROUNDS}`}</div><h2>${you ? 'Your turn' : `${esc(seat.name)}’s turn`}</h2>
  <p class="sub">${first ? `Turn order: ${g.seats.map(s => esc(s.name)).join(' → ')}` : `${esc(seat.name)} is on ${T.fmt(tot)}, ${ord(place)} place`}${here && !you ? '. This device: hand it over!' : ''}</p>
  ${can ? `<button class="btn primary big" data-act="roll10">Roll the dice</button>${!here ? `<p class="note">You’re the host, so you can roll for ${esc(seat.name)} if they’re away.</p>` : ''}` : `<p class="note pulse">Waiting for ${esc(seat.name)} to roll…</p>`}</div>`;
}
function decideModal(g) {
  const c = g.cur, n = c.c[c.decide] - 1, can = T.canAct(g, W()), nm = esc(g.seats[g.turnIdx].name);
  return `<div class="modal review good"><div class="kicker">${nm}</div><h3 style="color:var(--good)">${esc(NM(g).f93)} in ${c.decide}s!</h3><p class="mdetail">Keep the safe 0, or throw the ${n} extras at once. Any repeat scores minus their total; all different scores plus.</p>${can ? `<div class="acts"><button class="btn" data-act="keep">Keep the 0</button><button class="btn primary" data-act="gamble">${NM(g).gamble === 'gamble' ? 'Gamble' : esc(NM(g).gamble) + ':'} ${n} dice</button></div>` : `<p class="note pulse">${nm} is deciding…</p>`}</div>`;
}
function side(g) {
  return `<div class="sidehead"><h2>Scoreboard</h2><button class="ghost closebtn" data-act="side">Close</button></div>${scoreboardView(g)}<section class="sidelog"><h2>Game log</h2>${logView(g)}</section>`;
}

/* ---------- admin ---------- */
// Owner only: choose which Google sign-ins can see Admin and the test table. Guests never can.
function adminAccess() {
  const ids = [...new Set(Object.keys(people).concat(adminIds))].filter(id => id && id !== uid);
  const rows = ids.map(id => ({id, name: (people[id] || {}).name || 'Unknown player', on: adminIds.includes(id)})).sort((a, b) => (b.on - a.on) || a.name.localeCompare(b.name));
  return `<section class="panel adminacc"><h3>Who can see Admin</h3><p class="sub" style="margin:0 0 10px">You always can, as the page owner. Everyone else just plays: tick the people helping design the game. Only players signed in with Google can be added (guests can’t).</p>
    <div class="acclist">${rows.map(r => `<label class="accrow"><input type="checkbox" data-act="admintoggle" data-v="${esc(r.id)}" ${r.on ? 'checked' : ''}><span>${esc(r.name)}</span>${r.on ? '<span class="tag live">Admin</span>' : ''}</label>`).join('') || '<p class="note">Players signed in with Google show up here after they’ve signed in once.</p>'}</div></section>`;
}
// Who may switch a table to Original, and pick up an old player's name.
function friendList() {
  const fixed = id => id === uid || adminIds.includes(id), rows = Object.keys(people).map(id => ({id, name: people[id].name || '?', on: fixed(id) || friends[id] === true, fixed: fixed(id)})).sort((a, b) => (b.on - a.on) || a.name.localeCompare(b.name));
  return `<section class="panel adminacc"><h3>Who can use Original</h3><p class="sub" style="margin:0 0 10px">Tick the people you know. When one of them sits at a table, they can switch it from Generic to Original, and everyone at that table sees it. They can also pick their old name to get their old stats back. Admins always can. Only players signed in with Google can be added.</p>
    <div class="acclist">${rows.map(r => `<label class="accrow"><input type="checkbox" data-act="friendtoggle" data-v="${esc(r.id)}" ${r.on ? 'checked' : ''} ${r.fixed ? 'disabled' : ''}><span>${esc(r.name)}</span>${r.on ? `<span class="tag ver-original">${r.fixed ? 'Always' : 'Original'}</span>` : ''}</label>`).join('') || '<p class="note">Players signed in with Google show up here after they’ve signed in once.</p>'}</div></section>`;
}
function adminView() {
  if (!canAdmin) return '<p class="empty">Only the page owner and the people they choose can see this.</p>';
  const all = games.filter(g => Array.isArray(g.seats) && Array.isArray(g.turns) && g.seats.length), versions = [...new Set(all.map(g => g.rulesVersion || '?'))].sort();
  const list = all.filter(g => (adminSel.rules === 'all' || g.rulesVersion === adminSel.rules) && (adminSel.excluded || !g.excluded)), fins = list.filter(g => g.status === 'over'), s = stats(list.filter(counted));
  let h = `<section class="panel testcard"><div><h3>Test table</h3><p class="sub" style="margin:0">Play a practice game on this device to see and hear how things look. Force any hand, drag dice where you want them, jump to a roll-off or a close final round. Nothing is saved and it never counts toward stats.</p></div><button class="primary" data-act="test">Open test table</button></section>${friendList()}${isOwner ? adminAccess() : ''}${importCard()}
  <section><span class="step">Admin</span><h2 style="font-size:clamp(30px,4vw,40px)">Players, games and combos</h2><p class="sub">Turns from games that were ended early count in the odds and player numbers. Wins and final scores only come from finished games.</p>
  <div class="row"><label for="ad-rules" style="margin:0">Rules version</label><select id="ad-rules" style="width:auto"><option value="all">All versions</option>${versions.map(v => `<option ${adminSel.rules === v ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select><label style="margin:0;font-weight:500"><input type="checkbox" id="ad-ex" ${adminSel.excluded ? 'checked' : ''} style="width:auto;min-height:0"> Include excluded games</label></div>
  <div class="tiles"><div><b>${fins.length}</b><span>finished games</span></div><div><b>${list.length - fins.length}</b><span>unfinished or abandoned</span></div><div><b>${s.turns.length}</b><span>turns logged</span></div><div><b>${s.players.length}</b><span>players</span></div><div><b>${s.turns.filter(t => t.result === 'bushed').length}</b><span>${esc(ABBR.bushed)}</span></div><div><b>${s.turns.length ? (s.turns.reduce((a, t) => a + (t.result === 'bushed' ? 0 : Number(t.score) || 0), 0) / s.turns.length).toFixed(1) : '–'}</b><span>average turn score</span></div></div>
  <h3>Players</h3><div class="scroll"><table><thead><tr><th>Player</th><th>Games</th><th title="Games ended before the finish">Ended early</th><th>Wins</th><th>Win %</th><th>Avg final</th><th title="Lowest and highest final total in any finished game">Min/Max</th><th>Turns</th><th>Best turn</th><th>${esc(ABBR.pentagon)}</th><th>${esc(ABBR.f93)}</th><th>Gambles won</th><th>${esc(ABBR.twin)}</th><th>${esc(ABBR.bushed)}</th><th>${esc(ABBR.fill)} (avg)</th><th>Went first (won)</th><th>Rolls / turn</th><th>Most rolls in a turn</th></tr></thead><tbody>`;
  h += s.players.map(a => `<tr><td>${esc(a.name)} <span class="tag">${a.kind}</span></td><td>${a.games}</td><td>${a.early || '–'}</td><td>${a.wins}</td><td>${pct(a.wins, a.games)}</td><td>${avgFinal(a)}</td><td style="white-space:nowrap">${minMax(a)}</td><td>${a.turns}</td><td>${a.best === null ? '–' : T.fmt(a.best)}</td><td>${a.pentagon}</td><td>${a.f93}</td><td>${a.gam ? `${a.gamWin}/${a.gam}` : '–'}</td><td>${a.twin}</td><td>${a.bushed}</td><td>${a.fill ? `${a.fill} (${(a.fillSum / a.fill).toFixed(1)})` : '–'}</td><td>${a.first ? `${a.first} (${a.firstWins})` : '–'}</td> <td>${a.rollTurns ? (a.rolls / a.rollTurns).toFixed(1) : '–'}</td><td>${a.maxRolls || '–'}</td></tr>`).join('') || '<tr><td colspan="18" class="empty">No games with these filters.</td></tr>';
  h += `</tbody></table></div><div class="row" style="margin-top:8px"><button class="small" data-act="csv-players">Copy players as CSV</button><button class="small" data-act="csv-turns">Copy every turn as CSV</button></div>`;
  const n = s.turns.length || 1;
  h += `<h3 style="margin-top:24px">How turns end: your table vs the simulation</h3><p class="note" style="margin:0 0 10px">Red bar = your games. Black tick and grey figure = simulated smart play.</p>` + ['fill', 'pentagon', 'f93', 'twin', 'bushed'].map(k => [k, esc(ABBR[k])]).map(([k, l]) => { const p = 100 * s.turns.filter(t => t.result === k).length / n; return `<div class="bar"><span>${l}</span><span class="t"><i style="width:${p.toFixed(1)}%"></i><u style="left:${SIM[k]}%"></u></span><span class="v">${p.toFixed(1)}%</span><span class="v m">${SIM[k]}%</span></div>`; }).join('');
  h += `<h3 style="margin-top:24px">Games</h3>`;
  h += list.map(g => { const st = (() => { try { return T.standings(g); } catch (e) { return []; } })(), d = new Date(g.startedAt || g.createdAt), open = openDetails.has(g.id);
    return `<details class="game-row" data-id="${esc(g.id)}" ${open ? 'open' : ''}><summary><b>${isNaN(d) ? '' : esc(d.toLocaleDateString(undefined, {month: 'short', day: 'numeric'}))}</b><span>${g.seats.map(x => esc(x.name)).join(', ')}<br><span class="note">${g.status === 'over' ? `${esc((g.seats[g.winner] || {}).name)} won · ${esc({bushed: ABBR.bushed, cap: '100 cap', rounds: '10 rounds'}[g.endReason] || '')}` : esc(g.status === 'abandoned' ? 'ended early' : g.status)} · ${g.turns.length} turns · rules ${esc(g.rulesVersion || '?')}${g.excluded ? ' · <b>excluded</b>' : ''}</span></span><span class="tag">${g.tabletop ? 'Scorekeeper' : esc(String(g.id).toUpperCase())}</span></summary>
    <div class="inner"><ol class="seats">${st.map((x, k) => `<li><span>${k + 1}. ${esc(x.name)}</span><span>${T.fmt(x.total)}</span></li>`).join('')}</ol>${g.opening && g.opening.firstName ? `<p class="note">Went first: ${esc(g.opening.firstName)} (${g.opening.mode === 'choose' ? 'chosen' : 'rolled'})</p>` : ''}
    <ol class="log" style="max-height:260px">${(g.log || []).slice().reverse().map(e => `<li class="k-${esc(e.k)}"><i>R${e.round}</i><span>${esc(T.told(e.text, g))}</span></li>`).join('') || g.turns.slice().reverse().map(t => `<li><i>R${t.round}</i><span>${esc((g.seats[t.p] || {}).name)}: ${esc(ABBR[t.result] || t.result)} ${T.fmt(t.score)}</span></li>`).join('')}</ol>
    ${g.tabletop ? '<p class="note">Played at a real table. To change who it counts for, use the Scorekeeper.</p>' : `<div class="row" style="margin-top:8px"><button class="small" data-act="exclude" data-v="${esc(g.id)}">${g.excluded ? 'Count this game in stats again' : 'Exclude from stats (test game)'}</button></div>`}</div></details>`; }).join('') || '<p class="empty">No games yet.</p>';
  const gp = profiles.slice().sort((a, b) => a.name.localeCompare(b.name));
  h += `<h3 style="margin-top:24px">Player profiles</h3><div class="scroll"><table><thead><tr><th>Name</th><th>Type</th><th>PIN</th><th>Created</th></tr></thead><tbody>${Object.entries(people).map(([u, p]) => `<tr><td>${esc(p.name)}</td><td>Google${Object.entries(links).filter(([, o]) => o === u).map(([id]) => ` · was ${esc(oldName(id))} <button class="small" data-act="unlink" data-v="${esc(id)}">Undo</button>`).join('')}</td><td>–</td><td>${p.at ? esc(new Date(p.at).toLocaleDateString()) : ''}</td></tr>`).join('')}${Object.keys(oldPlayers).filter(id => !links[id]).map(id => `<tr><td>${esc(oldPlayers[id].name)}</td><td>Old account, not signed in here yet</td><td>–</td><td></td></tr>`).join('')}${gp.map(p => `<tr><td>${esc(p.name)}</td><td>Guest</td><td>${p.pin ? 'Yes' : 'No'}</td><td>${p.at ? esc(new Date(p.at).toLocaleDateString()) : ''}</td></tr>`).join('')}</tbody></table></div><p class="note">PINs are stored scrambled where nobody, including you, can read them.</p></section>`;
  return h;
}
function importCard() {
  return `<section class="panel adminacc"><h3>Bring over the old game</h3><p class="sub" style="margin:0 0 10px">Loads the private file with your group’s names, sounds, players and past games. Loading it again only adds what’s missing.</p><button data-act="import" ${busy === 'import' ? 'disabled' : ''}>${busy === 'import' ? 'Loading…' : 'Choose the private file'}</button></section>`;
}
async function importFile(file) {
  err = msg = ''; busy = 'import'; render(); let n = 0;
  try {
    const x = JSON.parse(await file.text()); if (x.type !== 'ten-dice-private') throw new Error('That isn’t the 10 Dice private file.');
    if (x.pack) { await net.set('pack', {v: x.pack.v, data: JSON.stringify(x.pack)}); usePack(x.pack); }
    (x.games || []).forEach(plainGame); // anyone can read a saved game, so the group's own names stay out of it
    for (const p of x.players || []) await net.set('old/u-' + p.id, {name: p.name});
    const have = await net.get('profiles') || {};
    for (const p of x.profiles || []) if (!have[p.pid]) await net.update('', {[`profiles/${p.pid}`]: {name: p.name, by: 'import', at: p.at, ...(p.pin ? {pin: true} : {})}, ...(p.pin ? {[`pins/${p.pid}`]: p.pin} : {})});
    for (const g of x.games || []) if (await net.importGame(g)) n++;
    msg = `Loaded. ${n} past game${n === 1 ? '' : 's'} added.`;
  } catch (e) { err = /denied/i.test(e.message || '') ? 'The database refused that. Open the owner link first.' : e.message || 'Couldn’t read that file.'; }
  busy = ''; render();
}
function csv(rows) { return rows.map(r => r.map(v => { const s = String(v ?? ''); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(',')).join('\n'); }
function adminList() { return games.filter(g => Array.isArray(g.seats) && Array.isArray(g.turns) && g.seats.length && (adminSel.rules === 'all' || g.rulesVersion === adminSel.rules) && (adminSel.excluded || !g.excluded)); }
function copy(text, what) { try { navigator.clipboard.writeText(text).then(() => { msg = `${what} copied.${what === 'Invite link' ? '' : ' Paste it into a spreadsheet.'}`; render(); setTimeout(() => { msg = ''; render(); }, 3000); }, () => { err = 'Your browser blocked copying.'; render(); }); } catch (e) { err = 'Your browser blocked copying.'; render(); } }

/* ---------- actions ---------- */
async function act(a, v) {
  if (['roll10', 'move', 'gamble', 'roll-all', 'reroll'].includes(a)) { quietUntil = 0; rumbleSoon(); }
  if (!['menu', 'undo', 'close'].includes(a)) menuOpen = false;
  if (a !== 'gpick' && a !== 'gnew') msg = '';
  switch (a) {
    case 'switch': if (gid && G && !TEST && seatedHere(G)) return askLeave(); location.hash = '#tables'; return leaveDevice();
    case 'hub': return view === 'table' && gid ? askLeave() : go('#tables');
    case 'leavegame': return askLeave();
    case 'google': {
      if (busy) return; busy = 'google'; err = ''; render();
      try { await net.google(); await begin(); }
      catch (e) { const c = String(e.code); err = /popup-closed|cancelled/.test(c) ? '' : /popup-blocked/.test(c) ? 'Your browser blocked the Google window. Allow pop-ups for this page and try again.' : /unauthorized-domain|operation-not-allowed|configuration-not-found/.test(c) ? 'Google sign-in isn’t switched on for this site yet.' : 'Google sign-in didn’t finish. Try again.'; }
      busy = ''; return render();
    }
    case 'alerts': return switchAlerts();
    case 'oldpick': return takeOld(v);
    case 'unlink': return askUser(`Unlink ${oldName(v)}?`, '', [['Unlink', 'Those old games stop counting for this player, and someone else can pick that name.', () => net.set('links/' + v, null).catch(() => { err = PERM; render(); }), 'primary']]);
    case 'invite': {
      const url = location.origin + location.pathname;
      if (navigator.share && matchMedia('(pointer: coarse)').matches) return navigator.share({title: '10 Dice', url}).catch(() => {});
      return askUser('Invite a friend', `Send this address to a friend. They sign in or pick a guest name, and they’re in.<br><input readonly value="${esc(url)}" onfocus="this.select()">`, [['Copy the link', '', () => copy(url, 'The link'), 'primary']], 'Close');
    }
    case 'tv': {
      try { const code = await net.makeCode(member.key, gid && !TEST ? gid : ''); return askUser('Show on a TV', `On the TV’s web browser, open <b>${esc(location.host + location.pathname)}</b> and type this code. It works for 10 minutes.<span class="bigcode">${code}</span>The TV only watches; it can’t roll.`, [], 'Done'); }
      catch (e) { err = PERM; return render(); }
    }
    case 'takeover': return commit(g => !isHere(g.host) && T.setHost(g, uid, ident.name, 'the host was away'));
    case 'import': { const i = document.createElement('input'); i.type = 'file'; i.accept = '.json'; i.onchange = () => i.files[0] && importFile(i.files[0]); i.click(); return; }
    case 'admin': return go('#admin');
    case 'open': return go('#t-' + v);
    case 'gpick': return guestPick(v);
    case 'grespell': return guestRespell(v);
    case 'gother': { const f = gflow; gflow = null; err = f ? `Pick a different name, like “${f.name.slice(0, 18)} 2”, so your stats don’t mix with theirs.` : ''; return render(); }
    case 'gnew': { const f = gflow; if (f) return guestCreate(f.purpose, f.name, f.pin); return; }
    case 'create': {
      const id = rid(5), g = T.newGame(id, uid, ident.name, dev, 'generic');
      try { await net.create(g); gid = id; await writeSeat(mySeat()); gid = null; alerts.announce(id); go('#t-' + id); }
      catch (e) { err = PERM; render(); }
      return;
    }
    case 'join': return writeSeat(mySeat());
    case 'leave': return askLeaveLobby();
    case 'unseat': return removeSeat(v);
    case 'couch': couchOpen = !couchOpen; gflow = null; err = ''; return render();
    case 'up': case 'down': { const ids = lobbySeats().map(s => s.id), i = +v, j = a === 'up' ? i - 1 : i + 1; if (j < 0 || j >= ids.length) return; [ids[i], ids[j]] = [ids[j], ids[i]]; return commit(g => { g.order = ids; }); }
    case 'mode': return commit(g => { if (g.status !== 'lobby') return false; g.openMode = v; });
    case 'skin': if (v !== 'original') return toPlain(); if (!canOriginal()) return; return commit(g => { if (g.status !== 'lobby') return false; g.skin = 'original'; g.origBy = uid; });
    case 'reroll': return commit(g => { g.openEpoch = (g.openEpoch || 1) + 1; });
    case 'roll-all': {
      if (v === openKey() && G.status === 'lobby') { if (!T.isHost(G, W())) return; const st = openingState(); return doRollAll(v, st.round, st.need, st.dice); }
      const stage = G.status === 'rolloff' ? G.ro : G.status === 'tiebreak' ? G.tb : null; if (!stage || stage.key !== v || !canAllFor(G, stage)) return;
      const ids = G.status === 'rolloff' ? G.seats.map(s => s.id) : G.tb.players.map(p => G.seats[p].id), st = T.deriveRolls(ids, keyedRolls(v), false);
      return doRollAll(v, st.round, st.need, 1);
    }
    case 'reload': location.reload(); return;
    case 'test': return go('#test');
    case 'friendtoggle': { const on = friends[v] !== true; friends = {...friends, [v]: on || undefined}; render(); return net.set('friends/' + v, on || null).catch(() => { err = PERM; render(); }); }
    case 'admintoggle': {
      if (!isOwner || !v) return;
      const next = adminIds.includes(v) ? adminIds.filter(x => x !== v) : adminIds.concat(v);
      adminIds = next; render();
      return net.set('admins/' + v, next.includes(v) || null).catch(() => { err = PERM; render(); });
    }
    case 'tpanel': testOpen = !testOpen; return paintGame();
    case 'tfirst': testKey = v; testNext = TPRE[v] ? TPRE[v].d.slice() : null; return paintGame();
    case 'tgamble': testGamble = v; return paintGame();
    case 'tskin': if (G) { G = {...G, skin: v}; } return render();
    case 'tjump': if (busy || (dt && dt.busy())) return; G = testJump(v); testOpen = false; dinged.clear(); if (dt) { dt.destroy(); dt = null; } app.innerHTML = ''; return render();
    case 'tfx': if (v === 'twin' && G) twinFx(G); if (v === 'ding' && window.TDSound) TDSound.ding(); if (v === 'dice' && window.TDSound) [0, 70, 130, 210, 260].forEach(ms => setTimeout(() => TDSound.land(), ms)); if (v === 'chalk') { chalkFx(); if (window.TDSound) { loadClips(); if (!TDSound.clip('chalk', .9)) setTimeout(() => TDSound.clip('chalk', .9), 600); } } if (v === 'bush' && window.TDSound) { loadClips(); if (!TDSound.clip('bush')) setTimeout(() => TDSound.clip('bush'), 600); } return;
    case 'still': store.set('td-still', document.documentElement.classList.toggle('still') ? '1' : '0'); return paintGame();
    case 'soundcheck': return soundCheck();
    case 'sound': if (window.TDSound) { TDSound.setOn(!TDSound.isOn()); if (TDSound.isOn()) TDSound.ding(); } return;
    case 'ro-ok': return commit(g => T.ackRolloff(g, dev, tableDevs(g)));
    case 'ro-force': return commit(g => !!g.roShow && clock() - (Date.parse(g.roShow.at) || 0) >= T.PASS_ANYONE_MS && T.ackRolloff(g));
    case 'ro-start': return commit(g => { if (g.status !== 'rolloff' || g.ro) return false; g.ro = {key: 'ro' + rid(8), round: g.round}; });
    case 'launch': return commit(g => {
      if (!T.isHost(g, W())) return false;
      if (g.skin === 'original' && !seatDocs.some(s => s.uid === g.origBy)) { g.skin = 'generic'; delete g.origBy; }
      const ss = lobbySeats().map(s => ({id: s.id, name: s.name, kind: s.kind, uid: s.uid || null, pid: s.pid || null, guest: !!s.guest, ctl: s.ctl || null}));
      return (g.openMode || 'roll') === 'choose' ? T.launch(g, ss, 'choose') : T.launch(g, ss, 'roll', openingState());
    });
    case 'roll10': {
      if ((dt && dt.busy()) || !G || !T.canAct(G, W()) || G.cur || G.awaitPass) return;
      if (TEST && testNext) { FORCE.length = 0; FORCE.push(...shuffle(testNext)); testNext = null; testKey = 'random'; }
      const d = T.roll(10); FORCE.length = 0;
      return commit(at(g => T.canAct(g, W()) && T.roll10(g, d)));
    }
    case 'move': { if ((dt && dt.busy()) || !G || !G.cur) return; if (!T.canAct(G, W())) return; const d = T.roll(1)[0]; return commit(at(g => T.canAct(g, W()) && T.move(g, +v, d))); }
    case 'pass': return commit(at(g => T.canPass(g, W()) && T.pass(g)));
    case 'react': return rx.toggle();
    case 'side': sideOpen = !sideOpen; return paintGame();
    case 'menu': menuOpen = !menuOpen; return paintGame();
    case 'closetbl': {
      const g = openGames.find(x => x.id === v); if (!g) return;
      const go2 = () => net.change(v, x => (x.turns.length ? T.endEarly(x, ident.name) : (x.status = 'abandoned', x.endedEarly = true))).catch(() => { err = PERM; render(); });
      return g.status === 'lobby' ? askUser('Close this table?', '', [['Close the table', 'It disappears from everyone’s list. No game has started, so nothing is lost.', go2, 'primary']]) : askUser('End this game for everyone?', '', [['End the game', `The game stops on every screen and can’t be picked up again. ${COUNTS}`, go2, 'primary']]);
    }
    case 'keep': return commit(at(g => T.canAct(g, W()) && T.decide(g, false)));
    case 'gamble': {
      if ((dt && dt.busy()) || !G || !G.cur || !G.cur.decide) return;
      if (TEST && testGamble !== 'random') { const n = Math.max(1, G.cur.c[G.cur.decide] - 1), six = shuffle([1, 2, 3, 4, 5, 6]); FORCE.length = 0; FORCE.push(...(testGamble === 'win' ? [6, 6].concat(six).slice(0, n) : six.slice(0, Math.min(n, 6)))); }
      const n = Math.max(1, G.cur.c[G.cur.decide] - 1), dice = T.roll(n); FORCE.length = 0;
      return commit(at(g => T.canAct(g, W()) && T.decide(g, true, dice)));
    }
    case 'undo': { const t = G.turns.at(-1), nm = t && (G.seats[t.p] || {}).name; if (!t) return;
      return askUser(`Undo ${nm}’s last turn?`, '', [['Undo the turn', `${esc(nm)}’s ${esc(NM()[t.result])} (${T.fmt(t.score)}) from round ${t.round} is taken back on every screen, and ${esc(nm)} rolls again.`, () => commit(at(g => T.isHost(g, W()) && T.undoLast(g, dev))), 'primary']]); }
    case 'close': if (G.status === 'lobby') return askUser('Close this table?', '', [['Close the table', 'It disappears from everyone’s list. No game has started, so nothing is lost.', async () => { if (await commit(g => { if (g.status !== 'lobby') return false; g.status = 'abandoned'; g.endedEarly = true; })) go('#tables'); }, 'primary']]); return askEnd(G);
    case 'board': boardOpen = !boardOpen; store.set('td-board', boardOpen ? '1' : '0'); return render();
    case 'rematch': if (TEST) { G = testJump('fresh'); if (dt) { dt.destroy(); dt = null; } app.innerHTML = ''; return render(); } {
      if (!G || G.status !== 'over' || G.rematch) return;
      const id = rid(5), ng = T.newGame(id, uid, ident.name, dev, G.origBy ? skinOf(G) : 'generic'), cw = G.clockwise || G.seats;
      ng.order = cw.map(s => s.id); ng.rematchOf = G.id; if (ng.skin === 'original') ng.origBy = G.origBy;
      try { const old = (await net.get('seats/' + G.id)) || {}, from = G.id; await net.create(ng); let i = 0;
        for (const s of cw) if (old[s.id]) await net.set(`seats/${id}/${s.id}`, {...old[s.id], at: net.now() + i++}).catch(() => {});
        await commit(g => { if (g.rematch) return false; g.rematch = id; }); if (gid === from) go('#t-' + id); }
      catch (e) { err = PERM; render(); }
      return;
    }
    case 'exclude': { const g = games.find(x => x.id === v); if (!g) return; try { await net.change(v, x => { x.excluded = !g.excluded; }); } catch (e) { err = PERM; render(); } return; }
    case 'csv-players': { const s = stats(adminList().filter(counted)); return copy(csv([['Player', 'Type', 'Games', 'Ended early', 'Turns', 'Wins', 'Win %', 'Avg final', 'Lowest final', 'Highest final', 'Best turn', ABBR.pentagon, ABBR.f93, 'Gambles', 'Gambles won', ABBR.twin, ABBR.bushed, ABBR.fill, ABBR.fill + ' avg', 'Went first', 'Won when first', 'Single-die rolls', 'Rolling turns', 'Most rolls in a turn']].concat(s.players.map(a => [a.name, a.kind, a.games, a.early, a.turns, a.wins, a.games ? Math.round(100 * a.wins / a.games) : '', a.avgN ? (a.avgSum / a.avgN).toFixed(1) : '', a.minFinal ?? '', a.maxFinal ?? '', a.best, a.pentagon, a.f93, a.gam, a.gamWin, a.twin, a.bushed, a.fill, a.fill ? (a.fillSum / a.fill).toFixed(1) : '', a.first, a.firstWins, a.rolls, a.rollTurns, a.maxRolls]))), 'Players table'); }
    case 'csv-turns': { const rows = [['Game', 'Rules', 'Date', 'Round', 'Player', 'Result', 'Phase', 'Number', 'Gamble', 'Gamble dice', 'Score', 'Single-die rolls', 'First roll']]; adminList().forEach(g => g.turns.forEach(t => rows.push([g.id, g.rulesVersion, (g.startedAt || g.createdAt || '').slice(0, 10), t.round, (g.seats[t.p] || {}).name, ABBR[t.result] || t.result, t.phase, t.num ?? '', t.gamble ?? '', (t.gdice || []).join(' '), t.score, (t.moves || []).length, (t.first || []).join(' ')]))); return copy(csv(rows), `${rows.length - 1} turns`); }
  }
}
/* ---------- keyboard and controller ----------
   W/S, the arrow keys, the D-pad or the left stick move the selection; Space, Enter, keyboard A or the A button
   does what's selected. B/Esc closes, Y/Tab opens the scoreboard, M mutes. Only things this device may do are
   ever selectable: the rollable dice (outermost die of each row, never the blocked row) and the buttons on the card. */
let selLane = null, selBtn = null, lastPad = null, padLoop = 0, padPrev = {}, padHeld = {dir: 0, next: 0};
const onGame = () => !!(G && $('g-modal') && dt && !dlg.open);
function kbMode(on) { document.body.classList.toggle('kbmode', on); if (on) applySel(); else clearSel(); }
function clearSel() { document.querySelectorAll('.kbsel,.kbfocus').forEach(e => e.classList.remove('kbsel', 'kbfocus')); }
function cardBtns() {
  const m = $('g-modal'); if (!m || !m.classList.contains('on')) return [];
  return [...m.querySelectorAll('button[data-act]:not([disabled])')].filter(b => b.offsetParent !== null);
}
function hotDice() {
  if (!dt || dt.busy()) return [];
  return [...document.querySelectorAll('.tdie.hot')].map(el => ({el, lane: +((el.closest('[data-lane]') || {}).dataset || {}).lane || laneOf(el)}))
    .filter(d => d.lane).sort((a, b) => b.lane - a.lane);   // row 6 (far) at the top
}
function laneOf(el) { const l = (el.getAttribute('aria-label') || '')[0]; return +l || 0; }
function targets() { const b = cardBtns(); return b.length ? {kind: 'btn', list: b} : {kind: 'die', list: hotDice()}; }
function applySel() {
  if (!onGame()) return; clearSel(); if (!document.body.classList.contains('kbmode')) return;
  const t = targets(); if (!t.list.length) return;
  if (t.kind === 'btn') { if (!t.list.includes(selBtn)) selBtn = t.list.find(b => b.classList.contains('primary')) || t.list[0]; selBtn.classList.add('kbfocus'); return; }
  let d = t.list.find(x => x.lane === selLane);
  if (!d) { d = t.list.reduce((best, x) => (selLane == null || Math.abs(x.lane - selLane) < Math.abs(best.lane - selLane) ? x : best), t.list[0]); selLane = d.lane; }
  d.el.classList.add('kbsel');
}
function moveSel(step) {
  if (!onGame()) return; kbMode(true); const t = targets(); if (!t.list.length) return;
  if (t.kind === 'btn') { const i = t.list.indexOf(selBtn); selBtn = t.list[((i < 0 ? 0 : i + step) + t.list.length) % t.list.length]; }
  else { const i = t.list.findIndex(x => x.lane === selLane); selLane = t.list[((i < 0 ? 0 : i + step) + t.list.length) % t.list.length].lane; }
  applySel();
}
function accept() {
  if (!onGame()) return; const t = targets(); if (!t.list.length) return;
  if (t.kind === 'btn') { const b = t.list.includes(selBtn) ? selBtn : t.list.find(x => x.classList.contains('primary')) || t.list[0]; selBtn = null; return act(b.dataset.act, b.dataset.v); }
  const d = t.list.find(x => x.lane === selLane) || t.list[0]; selLane = d.lane; act('move', String(d.lane));
}
function back() { if (menuOpen) { menuOpen = false; return paintGame(); } if (sideOpen) return act('side'); kbMode(false); }
const KEYS = {w: -1, arrowup: -1, arrowleft: -1, s: 1, arrowdown: 1, arrowright: 1};
document.addEventListener('keydown', ev => {
  if (ev.ctrlKey || ev.metaKey || ev.altKey || ev.target.closest('input,textarea,select,[contenteditable]')) return;
  const k = ev.key.toLowerCase();
  if (k === 'm' && !dlg.open) { ev.preventDefault(); if (!ev.repeat) act('sound'); return; }
  if (!onGame()) return;
  if (k in KEYS) { ev.preventDefault(); return moveSel(KEYS[k]); }
  if (k === ' ' || k === 'enter' || k === 'a') { ev.preventDefault(); if (!ev.repeat) { kbMode(true); accept(); } return; }
  if (k === 'escape' || k === 'b') { ev.preventDefault(); return back(); }
  if (k === 'tab' || k === 'y') { ev.preventDefault(); if (!ev.repeat) act('side'); return; }
});
document.addEventListener('pointerdown', () => { if (document.body.classList.contains('kbmode')) kbMode(false); }, true);
// Stop the browser also "clicking" whatever button happens to have focus when Space/Enter come back up.
document.addEventListener('keyup', ev => { if (onGame() && (ev.key === ' ' || ev.key === 'Enter') && !ev.target.closest('input,textarea,select,[contenteditable]')) ev.preventDefault(); });
// Xbox and other standard-layout controllers: A=0 B=1 X=2 Y=3, D-pad up/down/left/right = 12/13/14/15, left stick = axes 0/1.
function pads() { try { return [...(navigator.getGamepads ? navigator.getGamepads() : [])].filter(Boolean); } catch (e) { return []; } }
function padTick() {
  padLoop = 0; const list = pads(); if (!list.length) return;
  const now = performance.now();
  for (const gp of list) {
    const was = padPrev[gp.index] || [], down = i => !!(gp.buttons[i] && gp.buttons[i].pressed), press = i => down(i) && !was[i];
    if (gp.buttons.some(b => b.pressed)) lastPad = gp;
    if (onGame()) {
      if (press(0)) { kbMode(true); accept(); }
      if (press(1)) back();
      if (press(3)) act('side');
      const ax = gp.axes[1] || 0, ax0 = gp.axes[0] || 0;
      const dir = down(12) || down(14) || ax < -.55 || ax0 < -.55 ? -1 : down(13) || down(15) || ax > .55 || ax0 > .55 ? 1 : 0;
      if (dir && gp === lastPad) {
        if (dir !== padHeld.dir) { padHeld = {dir, next: now + 380}; moveSel(dir); }
        else if (now >= padHeld.next) { padHeld.next = now + 170; moveSel(dir); }   // holding the stick keeps stepping
      } else if (!dir && gp === lastPad) padHeld = {dir: 0, next: 0};
    }
    padPrev[gp.index] = gp.buttons.map(b => b.pressed);
  }
  padLoop = requestAnimationFrame(padTick);
}
window.addEventListener('gamepadconnected', ev => {
  if (!padLoop) padLoop = requestAnimationFrame(padTick);
  if (onGame()) splash('Controller connected', 'Stick or D-pad to choose · A to go · B to close · Y for scores');
});
if (pads().length && !padLoop) padLoop = requestAnimationFrame(padTick);
// A small rumble in the controller when your own dice land (only if one is in use). Phones don't vibrate.
function rumbleSoon() {
  const gp = lastPad; if (!gp || !gp.vibrationActuator || !gp.connected) return;
  setTimeout(() => whenIdle(() => { try { gp.vibrationActuator.playEffect('dual-rumble', {duration: 140, strongMagnitude: .25, weakMagnitude: .55}); } catch (e) {} }), 200);
}
window.__tdkeys = {applySel, targets: () => { const t = targets(); return {kind: t.kind, n: t.list.length, sel: t.kind === 'btn' ? (selBtn && selBtn.dataset.act) : selLane}; }}; // used by the tests
document.addEventListener('click', ev => { if (menuOpen && !ev.target.closest('.menuwrap')) { menuOpen = false; paintGame(); } const b = ev.target.closest('[data-act]'); if (b && !b.disabled) { ev.preventDefault(); act(b.dataset.act, b.dataset.v); } });
document.addEventListener('submit', ev => {
  const f = ev.target.closest('[data-form]'); if (!f) return; ev.preventDefault(); err = '';
  if (f.dataset.form === 'gname') nameSubmit($('c-name').value);
  if (f.dataset.form === 'tv') tvSubmit($('tv-code').value);
  if (f.dataset.form === 'gself') { gflow = null; guestStart($('g-name').value, $('g-pin').value); }
  if (f.dataset.form === 'gcouch') { gflow = null; guestSubmit('couch', $('cg-name').value, $('cg-pin').value); }
});
document.addEventListener('change', ev => {
  if (ev.target.id === 'ad-rules') { adminSel.rules = ev.target.value; render(); }
  if (ev.target.id === 'ad-ex') { adminSel.excluded = ev.target.checked; render(); }
});
document.addEventListener('toggle', ev => { const d = ev.target; if (d.matches && d.matches('details.game-row')) { if (d.open) openDetails.add(d.dataset.id); else openDetails.delete(d.dataset.id); } }, true);
window.addEventListener('hashchange', () => { if (/[#&]k=/.test(location.hash)) return location.reload(); route(); });
window.__tdx = {onLine: g => onLine(g), robar: g => robar(g), commit: fn => commit(fn)}; // used by the tests
window.__td = () => ({table: dt && dt.dbg(), modal: !!($('g-modal') && $('g-modal').__h), G: G && {v: G.v, status: G.status, turnIdx: G.turnIdx, cur: !!G.cur, moves: G.cur ? G.cur.moves.length : null, blocked: G.cur ? G.cur.blocked : null, awaitPass: !!G.awaitPass, turns: G.turns.length}, hidden: document.hidden});

/* ---------- boot ---------- */
/* Getting in: 1) Google, a guest name, or a TV code, 2) the tables. No invite needed (Evan, 2026-12-29).
   Links with a key in them, from before that, still work. The owner's link also opens Admin.
   The group's own names and artwork (Original) are for people switched on in Admin, and for whoever is at a table with them. */
const saved = k => store.get(`td-${k}-${env}`), keep = (k, v) => store.set(`td-${k}-${env}`, v);
let started = false, ownKey = '';
// Reads the invite out of the link, remembers it, and takes it out of the address bar.
function readLink() {
  const q = new URLSearchParams(location.hash.slice(1)); if (!q.get('k')) return;
  inviteKey = q.get('k'); ownKey = q.get('own') || ''; keep('key', inviteKey); if (ownKey) keep('own', ownKey); history.replaceState(null, '', location.pathname + location.search + '#tables');
}
async function begin() {
  err = '';
  if (!net.uid) { if (inviteKey) keep('key', inviteKey); gate = ''; ident = null; return render(); }
  const how = {own: ownKey || (member && member.own), tv: tvUser};
  member = (inviteKey && await net.enter(inviteKey, how)) || await net.enter('open', how); if (!member) throw new Error('not let in');
  inviteKey = member.key;
  const ownLink = !!ownKey;
  keep('key', member.key); if (member.own) { ownKey = ''; keep('own', ''); }
  uid = dev = net.uid; isOwner = !!member.own; start();
  await whoAmI();
  // The owner's link says what it did, so nobody has to guess.
  if (ownLink && ident) { msg = isOwner ? 'This Google account is the owner now. The Admin button is at the top, next to your name.' : 'To open Admin, tap Switch player at the top and sign in with Google.'; render(); }
}
async function whoAmI() {
  if (member.tv) return setIdent({kind: 'tv', name: 'TV'});
  if (net.isGoogle) {
    const me = await net.get('people/' + uid); if (me) { people[uid] = me; return setIdent({kind: 'google', name: me.name}); }
    // First visit: straight to the tables under the Google first name (Evan, 2026-12-29). It can be changed there, and old names are offered there too.
    [oldPlayers, links] = (await Promise.all([net.get('old'), net.get('links')])).map(x => x || {}); setProfiles(await net.get('profiles'));
    // The preview shares its sign-in with the test version, so someone who has a name there keeps it.
    if (env === 'next') { const name = await net.testName(); if (name) return nameSubmit(name); }
    ident = null; gate = 'name';
    if (!net.firstName) return render(); // no name on the Google account: the one case that still has to ask
    const used = new Set(Object.values(await net.get('people').catch(() => null) || {}).map(p => String(p.name).toLowerCase()));
    let n = 1, name = net.firstName; while (used.has(name.toLowerCase())) name = `${net.firstName.slice(0, 16)} ${++n}`;
    return nameSubmit(name);
  }
  let g = null; try { g = JSON.parse(saved('ident') || 'null'); } catch (e) {}
  if (g && g.pid && (await net.get(`claims/${uid}/${g.pid}`).catch(() => null))) return setIdent(g);
  ident = null; gate = ''; render();
}
async function guestStart(name, pin) {
  try { await net.anon(); if (!member || uid !== net.uid) { await begin(); if (!member) return; } if (!profiles.length) setProfiles(await net.get('profiles')); }
  catch (e) { err = 'Couldn’t connect. Check your signal and try again.'; return render(); }
  return guestSubmit('self', name, pin);
}
async function tvSubmit(code) {
  code = String(code).toUpperCase().replace(/[^A-Z]/g, ''); err = '';
  if (code.length !== 6) { err = 'The code is 6 letters.'; return render(); }
  try {
    if (net.isGoogle) await net.signOut(); await net.anon();
    const c = await net.lookupCode(code); if (!c) { err = 'That code isn’t right, or it’s more than 10 minutes old.'; return render(); }
    inviteKey = c.key; tvUser = true; if (c.gid) history.replaceState(null, '', '#t-' + c.gid); await begin();
  } catch (e) { err = 'Couldn’t connect. Try again.'; render(); }
}
async function leaveDevice() { store.set('td-ident-' + env, 'null'); if (alerts.state(net) === 'on') await alerts.turnOff(net).catch(() => {}); try { if (tvUser || (member && member.tv) || net.isGoogle) await net.signOut(); else { ident = null; gflow = null; return render(); } } catch (e) {} location.reload(); }
const setProfiles = v => { profiles = Object.entries(v || {}).map(([pid, p]) => ({...p, pid})).filter(p => p.name); };
const redraw = () => { const f = document.activeElement; if ((view === 'home' || view === 'admin' || !ident) && !(f && /INPUT|SELECT/.test(f.tagName)) && !(document.querySelector('.oldlink') || {}).open) render(); };
function merge() { const live = new Set(openGames.map(g => g.id)); games = openGames.concat(done.filter(g => !live.has(g.id)), tabletop); if (tabletop.length) games.sort((a, b) => String(b.startedAt || b.createdAt).localeCompare(String(a.startedAt || a.createdAt))); redraw(); }
function watchHub() {
  offOpen = net.watchOpen(l => {
    openGames = l.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))); gamesLoaded = true; merge(); if (!member.tv) alerts.tidy(net);
    // A table everyone walked away from ends by itself: 6 hours for a lobby, 12 for a game.
    if (!member.tv) l.filter(g => !recent(g, g.status === 'lobby' ? 6 : 12)).slice(0, 5).forEach(g => { if (tidied.has(g.id)) return; tidied.add(g.id); net.change(g.id, x => { x.status = 'abandoned'; x.endedEarly = true; x.cur = null; }).catch(() => {}); });
  }, () => { gamesLoaded = true; render(); });
}
const tidied = new Set();
/* ---------- Original: the group's own names, artwork and clips ---------- */
const isFriend = () => isOwner || adminIds.includes(uid) || friends[uid] === true;
let packOff = null, packFor = '';
// People switched on in Admin keep the pack on this device, and only download it again when it changes.
function ownPack() {
  if (!isFriend()) { if (packOff) { packOff(); packOff = null; dropPack(); render(); } if (saved('pack')) keep('pack', ''); return; }
  if (packOff) return;
  try { usePack(JSON.parse(saved('pack') || 'null')); } catch (e) {}
  packOff = net.watch('pack/v', async v => { if (!v || (PACK && PACK.v === v)) return void plainLogs(); try { const p = await net.getPack(); usePack(JSON.parse(p.data)); keep('pack', p.data); render(); plainLogs(); } catch (e) {} });
}
// Everyone else gets it for as long as they're at a table that plays Original. It isn't kept.
async function tablePack() {
  if (TEST || !ready || isFriend()) return;
  const want = G && gid && skinOf(G) === 'original' && G.origBy ? gid : '';
  if (want === packFor) return; packFor = want; if (!want) return dropPack();
  for (let i = 0; i < 6 && packFor === want; i++) { // the database lets us in once it has seen us at the table
    try { const p = await net.getPack(want); if (packFor === want && p) { usePack(JSON.parse(p.data)); render(); } return; } catch (e) { await new Promise(r => setTimeout(r, 500 + 700 * i)); }
  }
  if (packFor === want) packFor = ''; 
}
// Only someone who is switched on, and sitting at the table, can turn Original on.
const canOriginal = () => TEST || (isFriend() && seatDocs.some(x => x.uid === uid));
const toPlain = () => commit(g => { if (g.status !== 'lobby' || g.skin === 'generic') return false; g.skin = 'generic'; delete g.origBy; });
// Games saved before 0.11 have the group's own names in their logs. An admin's device swaps those for the {fill} kind, once.
let cleaning = false;
const plainText = t => ['pentagon', 'f93', 'twin', 'fill', 'bushed'].reduce((x, k) => (PACK && PACK.names[k] && PACK.names[k] !== PLAIN[k] ? x.split(PACK.names[k]).join(`{${k}}`) : x), String(t));
function plainGame(g) { let n = 0; const fix = (o, k) => { if (o && typeof o[k] === 'string') { const t = plainText(o[k]); if (t !== o[k]) { o[k] = t; n++; } } }; fix(g, 'note'); (g.log || []).forEach(e => fix(e, 'text')); return n; }
async function plainLogs() {
  if (cleaning || !canAdmin || !PACK) return; cleaning = true;
  for (const x of done.slice()) if (plainGame(JSON.parse(JSON.stringify(x)))) await net.change(x.id, g => plainGame(g) > 0).catch(() => {});
  cleaning = false;
}
function start() {
  if (started) return; started = true;
  const w = (p, set) => net.watch(p, v => { set(v || {}); redraw(); });
  net.watch('admins', v => {
    adminIds = Object.keys(v || {}); const was = canAdmin; canAdmin = isOwner || adminIds.includes(uid); ownPack();
    if (was !== canAdmin) { if (!canAdmin && (view === 'admin' || TEST)) location.hash = '#tables'; if (ident) route(); } else if (view === 'admin') render();
  });
  canAdmin = isOwner; w('people', v => { people = v; }); w('old', v => { oldPlayers = v; }); w('links', v => { links = v; }); w('profiles', setProfiles);
  net.watch('online', v => { onlineAll = v || {}; if (view === 'table' && G && G.status === 'lobby') render(); else redraw(); });
  net.watch('tabletop', v => { tabletop = Object.entries(v || {}).map(([id, x]) => fromTabletop(id, x)).filter(Boolean); merge(); });
  net.archive(l => { done = l; merge(); plainLogs(); });
  w('friends', v => { friends = v; ownPack(); });
}
window.__net = () => net; // used by the tests
(async () => {
  readLink(); inviteKey = inviteKey || saved('key') || ''; ownKey = ownKey || saved('own') || '';
  const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && new URLSearchParams(location.search).get('emu');
  const slow = setTimeout(() => { if (!ready) { ready = true; gate = 'offline'; offline = 'Check your connection; this page keeps trying.'; render(); } }, 12000);
  try {
    net = await connect({emulator: local}); T.setClock(() => net.now()); await net.ready();
    net.onClosed = alerts.closed; net.onOnline = up => { lineChanged(up); if (up && member) alerts.tidy(net); if (view === 'table') paintGame(); };
    if (net.uid) await begin(); else gate = '';
    if (gate === 'offline') gate = '';
  } catch (e) { console.warn(e); gate = 'offline'; offline = 'The game server didn’t answer. Check your connection and try again.'; }
  clearTimeout(slow); ready = true; if (ident) route(); else render();
})();
}
