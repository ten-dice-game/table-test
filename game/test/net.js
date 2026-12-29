// Everything that talks to Firebase: signing in, live tables, saving moves, and the finished-games archive.
import { firebaseConfig } from './config.js?v=0.12';
const SIDE = (/\/(test|next)\/[^/]*$/.exec(new URL(import.meta.url).pathname) || [])[1]; // test: the test version. next: the preview of new features. Each has its own practice games.
const FB = new URL(SIDE ? '../vendor/firebase-13.5.1/' : './vendor/firebase-13.5.1/', import.meta.url).href;
export const env = SIDE || 'live';
const DONE = ['over', 'abandoned'];
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const hex = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => b.toString(16).padStart(2, '0')).join('');
const denied = e => /permission.denied/i.test(`${e && e.code} ${e && e.message}`);
const wait = ms => new Promise(r => setTimeout(r, ms));
const LISTS = { t: 'turns', l: 'log', u: 'undos' }, OPEN = ['lobby', 'playing', 'rolloff', 'tiebreak'];
const key3 = i => String(i).padStart(3, '0');
function tabId() { try { let t = sessionStorage.getItem('td-tab'); if (!t) sessionStorage.setItem('td-tab', t = hex(8)); return t; } catch (e) { return hex(8); } }

/* A game is saved in pieces: a small "core" that changes with every move, plus one short text per finished turn
   and per log line. A move therefore sends a kilobyte or two to each screen instead of the whole game. */
export function encode(g, { by, tag, now }) {
  const core = { ...g }; for (const k of Object.values(LISTS)) delete core[k];
  delete core.v; delete core.updatedAt;
  core.tags = (g.tags || []).filter(t => t !== tag).concat(tag).slice(-8); // lets a device recognise its own save after a dropped signal
  const s = g.status === 'playing' && !g.awaitPass && !g.roShow ? g.seats[g.turnIdx] : null, live = OPEN.includes(g.status);
  const rec = { at: now, by, host: g.host, status: g.status, core: JSON.stringify(core), open: live || null, fin: live ? null : now,
    orig: (g.skin === 'original' && g.origBy) || null, // who switched this table to Original. The database checks that they may.
    turnUid: (s && s.ctl) || null, turnPid: (s && s.pid) || null };
  for (const [k, name] of Object.entries(LISTS)) rec[k] = (g[name] || []).map(x => JSON.stringify(x));
  return rec;
}
export function decode(id, r) {
  if (!r || typeof r.core !== 'string') return null;
  try {
    const g = JSON.parse(r.core);
    for (const [k, name] of Object.entries(LISTS)) g[name] = Object.keys(r[k] || {}).sort().map(i => JSON.parse(r[k][i]));
    if (!g.undos.length) delete g.undos;
    g.id = id; g.v = r.v; g.host = r.host; g.status = r.status; g.updatedAt = new Date(r.at).toISOString();
    return g;
  } catch (e) { return null; }
}

export async function connect({ emulator } = {}) {
  const [{ initializeApp }, A, D] = await Promise.all(['app', 'auth', 'database'].map(n => import(`${FB}firebase-${n}.js`)));
  const app = initializeApp(emulator ? { ...firebaseConfig, databaseURL: `http://127.0.0.1:${emulator}?ns=demo-ten-dice-default-rtdb`, apiKey: 'practice', projectId: 'demo-ten-dice' } : firebaseConfig, 'play'); // its own name, so signing in here doesn't touch the Scorekeeper
  const auth = A.initializeAuth(app, { persistence: [A.indexedDBLocalPersistence, A.browserLocalPersistence], popupRedirectResolver: A.browserPopupRedirectResolver });
  if (emulator) A.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  return Object.assign(new Net(A, D, auth, D.getDatabase(app)), { app, lib: FB });
}

class Net {
  constructor(A, D, auth, db) {
    Object.assign(this, { A, D, auth, db, tab: tabId(), online: false, offset: 0, onOnline: () => {}, onClosed: () => {} });
    D.onValue(D.ref(db, '.info/serverTimeOffset'), s => { this.offset = s.val() || 0; });
    D.onValue(D.ref(db, '.info/connected'), s => { this.online = s.val() === true; this.reactAt = null; if (this.online && this.table) this.announce(); if (this.online) this.markOnline(true); this.onOnline(this.online); });
    setInterval(() => { if (document.visibilityState === 'visible') this.checkLine(); }, 5000);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') { this.hiddenAt = Date.now(); return; }
      // A phone can hold a dead line for a long time after waking without noticing, so start a fresh one.
      if (this.hiddenAt && Date.now() - this.hiddenAt > 2000) this.redial();
    });
  }
  ref(p) { return this.D.ref(this.db, `play/${env}${p ? '/' + p : ''}`); }
  now() { return Date.now() + this.offset; }
  get stamp() { return this.D.serverTimestamp(); }
  get uid() { return this.auth.currentUser ? this.auth.currentUser.uid : null; }
  get isGoogle() { return !!this.auth.currentUser && !this.auth.currentUser.isAnonymous; }
  get email() { return (this.auth.currentUser && this.auth.currentUser.email) || ''; }
  get firstName() { return ((this.auth.currentUser && this.auth.currentUser.displayName) || '').split(' ')[0].slice(0, 20); }
  redial() { this.D.goOffline(this.db); this.D.goOnline(this.db); }
  async checkLine() {
    if (this.checking || !this.uid) return; this.checking = true;
    try { await Promise.race([this.D.set(this.D.ref(this.db, `pings/${this.uid}`), this.stamp), wait(4000).then(() => { throw new Error('timeout'); })]); }
    catch (e) { if (!denied(e)) this.redial(); }
    this.checking = false;
  }

  /* ---------- signing in ---------- */
  ready() { return this.auth.authStateReady(); }
  async google() {
    const p = new this.A.GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' });
    await this.A.signInWithPopup(this.auth, p);
  }
  async anon() { if (!this.uid) await this.A.signInAnonymously(this.auth); }
  signOut() { return this.A.signOut(this.auth); }
  // Anyone can come in, with the key 'open'. Keys from old invite links work too, and mean the same. Remembered on their side.
  async enter(key, { own, tv } = {}) {
    const mine = (await this.get(`members/${this.uid}`)) || {};
    if (key === 'open' && mine.key) key = mine.key;
    if (mine.tv) tv = true; // a TV stays a TV until it signs out
    if (key && (mine.key !== key || (own && mine.own !== own) || !!mine.tv !== !!tv)) {
      const m = { key, at: this.stamp }; if (tv) m.tv = true; if (own && this.isGoogle) m.own = own; else if (mine.own) m.own = mine.own;
      try { await this.set(`members/${this.uid}`, m); } catch (e) { if (denied(e)) return null; throw e; }
      return { ...m };
    }
    return mine.key ? mine : null;
  }

  /* ---------- plain reads and writes ---------- */
  async testName() { try { return ((await this.D.get(this.D.ref(this.db, `play/test/people/${this.uid}`))).val() || {}).name || ''; } catch (e) { return ''; } }
  async get(p) { return (await this.D.get(this.ref(p))).val(); }
  set(p, v) { return this.D.set(this.ref(p), v); }
  update(p, v) { return this.D.update(this.ref(p), v); }
  watch(p, cb, bad) { return this.D.onValue(this.ref(p), s => cb(s.val()), bad || (() => {})); }
  // For things that are written once. A copy re-sent after a dropped signal is refused, but it did arrive.
  async setOnce(p, v, mine) { try { await this.set(p, v); return true; } catch (e) { if (!denied(e)) throw e; const got = await this.get(p); if (got && mine(got)) return true; if (got) return false; throw e; } }

  /* ---------- tables ---------- */
  watchOpen(cb, bad) {
    const { D } = this;
    return D.onValue(D.query(this.ref('games'), D.orderByChild('open'), D.equalTo(true)), s => { const l = []; s.forEach(c => { const g = decode(c.key, c.val()); if (g) l.push(g); }); cb(l); }, bad);
  }
  create(g) {
    const { t, l, ...rec } = encode(g, { by: this.uid, tag: hex(8), now: this.stamp });
    return this.set(`games/${g.id}`, { ...rec, v: 1, created: this.now(), re: g.rematchOf || null, t: this.pack3(t), l: this.pack3(l), u: null });
  }
  pack3(list) { return Object.fromEntries(list.map((x, i) => [key3(i), x])); }
  // Keeps one table live. cb gets every version the database has confirmed; our own unconfirmed saves stay out of it.
  openTable(id, cb, bad) {
    const t = this.table = { id, rec: null, sending: null };
    const off = this.D.onValue(this.ref('games/' + id), s => {
      const r = s.val(); t.latest = r;
      if (t.sending && r && this.tagOf(r) === t.sending) return;
      t.rec = r; cb(decode(id, r));
    }, bad);
    this.announce();
    t.close = () => { off(); t.closed = true; if (this.table === t) this.table = null; if (t.mark) this.D.remove(t.mark).catch(() => {}); if (t.gone) t.gone.cancel(); };
    t.cb = cb; return t;
  }
  // Tells the table this screen is here, and has the database clear it if the screen vanishes.
  announce() {
    const t = this.table; if (!t || t.closed || !this.who) return;
    // Every connection gets its own mark. The database clears a mark when its connection dies, which can be a minute late, and that must not wipe the new one.
    const old = t.mark, r = t.mark = this.ref(`seen/${t.id}/${this.uid}/${hex(8)}`);
    t.gone = this.D.onDisconnect(r); t.gone.remove().catch(() => {});
    this.D.set(r, { n: this.who, at: this.stamp }).then(() => old && this.D.remove(old)).catch(() => {});
  }
  tagOf(r) { try { return JSON.parse(r.core).tags.at(-1); } catch (e) { return null; } }
  has(r, tag) { try { return JSON.parse(r.core).tags.includes(tag); } catch (e) { return false; } }
  /* Saves the next version of a table. It only goes in if nobody else saved first.
     'ok': saved. 'stale': someone else moved first, so redo it on top of theirs. 'denied': not allowed. */
  async save(t, g) {
    const was = t.rec.status, res = await this.saveNext(t, g);
    if (res === 'ok' && DONE.includes(g.status) && !DONE.includes(was)) this.onClosed(t.id);
    return res;
  }
  async saveNext(t, g) {
    const base = t.rec, tag = hex(8), rec = encode(g, { by: this.uid, tag, now: this.stamp }), up = { v: base.v + 1 };
    for (const [k, v] of Object.entries(rec)) {
      if (!LISTS[k]) { up[k] = v; continue; }
      const old = base[k] || {};
      v.forEach((x, i) => { if (old[key3(i)] !== x) up[`${k}/${key3(i)}`] = x; });
      for (const i of Object.keys(old)) if (+i >= v.length) up[`${k}/${i}`] = null;
    }
    t.sending = tag; const nudge = setTimeout(() => this.checkLine(), 2500);
    try { await this.D.update(this.ref('games/' + t.id), up); t.sending = null; t.rec = t.latest; return 'ok'; }
    catch (e) {
      t.sending = null; if (!denied(e)) throw e;
      if (t.latest) t.rec = t.latest;
      // The version that beat ours can reach us a moment after the refusal.
      for (let i = 0; i < 30 && t.rec && t.rec.v <= base.v; i++) await wait(100);
      if (t.rec && this.has(t.rec, tag)) return 'ok';
      return t.rec && t.rec.v > base.v ? 'stale' : 'denied';
    } finally { clearTimeout(nudge); }
  }
  // The group's own names and artwork. People switched on in Admin can always load them; anyone else only while they're at a table that plays Original.
  async getPack(gid) { if (gid) await this.set(`packat/${this.uid}`, gid); return this.get('pack'); }
  read(t) { return t.rec ? decode(t.id, t.rec) : null; }
  // Past games from the old version. Only the owner's import can write these, and only where no game exists yet.
  async importGame(g) {
    if ((await this.D.get(this.ref(`games/${g.id}/v`))).exists()) return false;
    const { t, l, u, ...rec } = encode(g, { by: this.uid, tag: 'import', now: Date.parse(g.finishedAt || g.updatedAt || g.createdAt) });
    await this.set(`games/${g.id}`, { ...rec, imp: true, v: g.v || 1, created: Date.parse(g.createdAt), t: this.pack3(t), l: this.pack3(l), u: this.pack3(u) }); return true;
  }
  // For changing a table from the outside (closing it, leaving it out of the stats).
  async change(id, fn) {
    for (let i = 0; i < 4; i++) {
      const rec = await this.get('games/' + id), g = decode(id, rec); if (!g || fn(g) === false) return false;
      const res = await this.save({ id, rec, latest: null }, g).catch(() => 'denied'); if (res === 'ok') return true;
    }
    throw new Error('denied');
  }

  /* ---------- finished games ----------
     Kept on this device, so each visit only downloads the ones that are new. */
  async archive(cb) {
    const { D } = this, box = await shelf(), had = box ? await box.all(env) : [], games = new Map(had.map(x => [x.id, x]));
    const emit = () => cb([...games.values()].map(x => decode(x.id, x.rec)).filter(Boolean).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))));
    emit();
    const from = Math.max(0, ...had.map(x => x.rec.fin || 0)) + 1;
    return D.onValue(D.query(this.ref('games'), D.orderByChild('fin'), D.startAt(from)), s => {
      s.forEach(c => { const x = { k: env + c.key, env, id: c.key, rec: c.val() }; games.set(c.key, x); if (box) box.put(x); }); emit();
    }, () => {});
  }

  /* ---------- who is online ----------
     state: {i: player id, n: name, w: what they're doing, g: table, h: true while the page is in the background}, or null for nobody. */
  here(state) { this.me = state; if (this.online) this.markOnline(false); }
  markOnline(fresh) {
    const old = this.onMark;
    if (!this.me) { this.onMark = null; if (old) this.D.remove(old).catch(() => {}); return; }
    // A new mark for every connection, for the same reason as in announce().
    if (fresh || !old) { this.onMark = this.ref(`online/${this.uid}/${hex(8)}`); this.D.onDisconnect(this.onMark).remove().catch(() => {}); }
    this.D.set(this.onMark, { ...this.me, at: this.stamp }).then(() => { if (old && old !== this.onMark) return this.D.remove(old); }).catch(() => {});
  }

  /* ---------- live reactions ---------- */
  // One spot per screen, written over each time, so reactions never pile up. e is one digit per emoji.
  react(id, e) {
    const r = this.ref(`react/${id}/${this.uid}/${this.tab}`);
    if (this.reactAt !== id) { this.reactAt = id; this.D.onDisconnect(r).remove().catch(() => {}); }
    return this.D.set(r, { n: this.who || '?', e, s: hex(4), at: this.stamp }).catch(() => {});
  }

  /* ---------- TV codes ---------- */
  async makeCode(key, gid) {
    const code = Array.from(crypto.getRandomValues(new Uint32Array(6)), n => LETTERS[n % LETTERS.length]).join('');
    await this.set(`codes/${code}`, { key, at: this.stamp, ...(gid ? { gid } : {}) }); return code;
  }
  lookupCode(code) { return this.get(`codes/${code}`).catch(e => { if (denied(e)) return null; throw e; }); }
}

function shelf() {
  return new Promise(done => {
    let rq; try { rq = indexedDB.open('ten-dice', 1); } catch (e) { return done(null); }
    rq.onupgradeneeded = () => rq.result.createObjectStore('fin', { keyPath: 'k' });
    rq.onerror = () => done(null);
    rq.onsuccess = () => { const st = m => rq.result.transaction('fin', m).objectStore('fin');
      done({ all: e => new Promise(r => { const q = st('readonly').getAll(); q.onsuccess = () => r(q.result.filter(x => x.env === e)); q.onerror = () => r([]); }), put: x => { try { st('readwrite').put(x); } catch (e) {} } }); };
  });
}
