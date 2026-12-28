// Everything that talks to Firebase. One TableClient is one connected device.
import { initializeApp } from './vendor/firebase-app.js';
import { initializeAuth, browserLocalPersistence, inMemoryPersistence, signInAnonymously, connectAuthEmulator } from './vendor/firebase-auth.js';
import { getDatabase, connectDatabaseEmulator, ref, onValue, set, get, update, runTransaction, serverTimestamp,
  onDisconnect, goOffline, goOnline } from './vendor/firebase-database.js';
import { newTurn, play, rollDice, diceNeeded } from './engine.js';

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
export const MAX_SEATS = 10;
const uniq = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), b => b.toString(16).padStart(2, '0')).join('');
const timeout = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), ms))]);
let appCount = 0;
function savedTab() {
  try { return sessionStorage.getItem('tab') || (sessionStorage.setItem('tab', uniq()), sessionStorage.getItem('tab')); }
  catch { return uniq(); }
}

export class TableClient {
  constructor(config, { emulator = null, robot = false } = {}) {
    this.app = initializeApp(config, `client${appCount++}`);
    this.auth = initializeAuth(this.app, { persistence: robot ? inMemoryPersistence : browserLocalPersistence });
    this.db = getDatabase(this.app);
    if (emulator) {
      connectAuthEmulator(this.auth, `http://127.0.0.1:${emulator.auth}`, { disableWarnings: true });
      connectDatabaseEmulator(this.db, '127.0.0.1', emulator.db);
    }
    this.robot = robot;
    this.tab = robot ? uniq() : savedTab(); // a refresh is still the same screen
    this.connected = false;
    this.asleep = false;
    this.data = { game: null, seats: {}, open: {}, seen: {}, taps: {} };
    this.moveTimes = new Map();  // move number -> server time it was saved
    this.delays = new Map();     // device key -> Map(move number -> ms)
    this.versions = [];          // every move number this device was shown
    this.tapsSent = 0;
    this.wakes = [];
    this.shownAt = 0;            // when this screen last changed
    this.onChange = () => {};
    this.unsubs = [];
  }

  async signIn() {
    const { user } = await signInAnonymously(this.auth);
    this.uid = user.uid;
    this.watchdog = setInterval(() => this.checkLine(), 5000);
  }

  path(p) { return ref(this.db, `tables/${this.code}/${p}`); }

  // For things that can only be written once. A write re-sent after a dropped signal is refused
  // when the first copy already arrived, and that still counts as saved.
  async setOnce(path, value, isMine = () => true) {
    try { await set(this.path(path), value); }
    catch (e) {
      const saved = (await get(this.path(path)).catch(() => null))?.val();
      if (!saved || !isMine(saved)) throw e;
    }
  }

  async createTable(rounds) {
    this.code = Array.from({ length: 5 }, () => LETTERS[crypto.getRandomValues(new Uint32Array(1))[0] % LETTERS.length]).join('');
    await this.setOnce('game', {
      v: 0, at: serverTimestamp(), host: this.uid, phase: 'lobby', rounds,
      round: 1, turn: 0, ...newTurn(), last: { id: uniq(), who: this.uid, text: 'Table opened', score: 0 }
    }, saved => saved.host === this.uid);
    return this.code;
  }

  async enter(code, name, { sit }) {
    this.code = code;
    this.name = name;
    const game = (await get(this.path('game'))).val();
    if (!game) throw new Error('There is no table with that code.');
    if (sit) {
      const seats = (await get(this.path('seats'))).val() || {};
      if (!seats[this.uid]) {
        if (game.phase !== 'lobby') throw new Error('That game has already started. You can still watch it.');
        if (Object.keys(seats).length >= MAX_SEATS) throw new Error('That table is full.');
        await this.setOnce(`seats/${this.uid}`, { name, at: serverTimestamp() });
      }
    }
    const loaded = Object.keys(this.data).map(key => new Promise(done => {
      this.unsubs.push(onValue(this.path(key), snap => {
        done();
        this.data[key] = snap.val() || (key === 'game' ? null : {});
        if (key === 'game') this.gotGame();
        if (key === 'seen') this.gotSeen();
        this.onChange(this);
      }));
    }));
    this.unsubs.push(onValue(ref(this.db, '.info/connected'), snap => {
      this.connected = snap.val() === true;
      if (this.connected) {
        onDisconnect(this.path(`seen/${this.uid}/${this.tab}/on`)).set(false);
        this.reportSeen(true);
      }
      this.onChange(this);
    }));
    await Promise.all(loaded);
  }

  // Tell the table which move this screen is showing, stamped with the server's clock.
  // A repeat after reconnecting is marked late, because its time says nothing about how fast the move arrived.
  reportSeen(repeat = false) {
    if (!this.data.game) return;
    update(this.path(`seen/${this.uid}/${this.tab}`), {
      name: this.name, v: this.data.game.v, at: serverTimestamp(), on: true, late: repeat || this.data.game.v === this.lateMove || null
    }).catch(() => {});
  }

  gotGame() {
    const g = this.data.game;
    if (!g) return;
    this.moveTimes.set(g.v, g.at);
    if (this.versions.at(-1) !== g.v) {
      // Moves found on arrival or after waking are not counted as slow.
      if (this.asleep || !this.versions.length) this.lateMove = g.v;
      this.versions.push(g.v);
      this.shownAt = Date.now();
      this.reportSeen();
    }
  }

  gotSeen() {
    for (const [uid, tabs] of Object.entries(this.data.seen)) for (const [tab, s] of Object.entries(tabs)) {
      // The old line can be declared dead after the new one is up; correct the record.
      if (uid === this.uid && tab === this.tab && s.on === false && this.connected && !this.asleep) this.reportSeen(true);
      const sent = this.moveTimes.get(s.v);
      const key = `${uid}/${tab}`;
      // A report stuck on a dead line goes out again on reconnecting with a new, misleading time.
      // The late-marked repeat that follows it shows which one to throw away.
      if (s.late && this.delays.get(key)?.get(s.v) > 2000) this.delays.get(key).delete(s.v);
      if (sent === undefined || s.late || s.v === 0 || s.on === false) continue;
      if (!this.delays.has(key)) this.delays.set(key, new Map());
      const m = this.delays.get(key);
      // Only the first report of a move counts; later ones are reconnects.
      if (!m.has(s.v) || uid === this.uid) m.set(s.v, s.at - sent);
    }
  }

  // A phone can hold a dead line for a long time without noticing. Check it, and redial if it is dead.
  async checkLine() {
    if (this.asleep || this.checking) return;
    this.checking = true;
    try { await timeout(set(ref(this.db, `pings/${this.uid}`), serverTimestamp()), 4000); }
    catch { this.redial(); }
    this.checking = false;
  }
  redial() { goOffline(this.db); goOnline(this.db); }

  sleep() { this.asleep = true; this.sleptAt = Date.now(); }
  async wake() {
    if (!this.asleep) return;
    const start = performance.now(), away = Date.now() - this.sleptAt;
    if (away > 2000) this.redial();
    // The server answers in order, so once this write is confirmed the table is current.
    await set(ref(this.db, `pings/${this.uid}`), serverTimestamp()).catch(() => {});
    this.asleep = false;
    this.wakes.push({ away, ms: Math.round(performance.now() - start) });
    this.reportSeen(true);
    this.onChange(this);
  }

  // Apply one change to the latest saved game. If anyone else got there first, nothing is overwritten.
  async change(fn) {
    const id = uniq(), v = this.data.game.v;
    // No answer soon? The line may be dead, so test it now instead of waiting for the next check.
    const nudge = setTimeout(() => this.checkLine(), 2500);
    const res = await runTransaction(this.path('game'), g => {
      if (!g) return null; // nothing cached yet; the server answers with the real game and this runs again
      if (g.v !== v) return undefined;
      const next = fn(structuredClone(g));
      if (!next) return undefined;
      return { ...next, v: v + 1, at: serverTimestamp(), last: { ...next.last, id, who: this.uid } };
    }, { applyLocally: false }).catch(async e => {
      // Refused, either because our first copy already arrived or because someone else moved first.
      // The newer game can reach us just after the refusal, so give it a moment.
      for (let i = 0; i < 20 && this.data.game.v === v; i++) await new Promise(r => setTimeout(r, 100));
      const now = this.data.game;
      if (now.v > v) return { committed: false, snapshot: { val: () => now } };
      throw e;
    }).finally(() => clearTimeout(nudge));
    return res.committed || res.snapshot.val()?.last.id === id;
  }

  start() {
    const order = Object.entries(this.data.seats).sort((a, b) => a[1].at - b[1].at || (a[0] < b[0] ? -1 : 1)).map(e => e[0]).slice(0, MAX_SEATS);
    if (order.length < 2) return false;
    return this.change(g => g.phase === 'lobby' && { ...g, phase: 'open', order, last: { text: 'Everyone roll one die to see who goes first', score: 0 } });
  }

  async rollOpening() {
    await this.setOnce(`open/${this.uid}`, rollDice(1)[0]);
  }

  // Highest die goes first, then round the table. In this test, ties go to whoever sat down first.
  maybeBegin() {
    const g = this.data.game, open = this.data.open;
    if (g?.phase !== 'open' || !g.order.includes(this.uid) || !g.order.every(u => open[u])) return;
    const first = g.order.reduce((best, u, i) => open[u] > open[g.order[best]] ? i : best, 0);
    return this.change(s => s.phase === 'open' && {
      ...s, phase: 'play', first, turn: first, scores: Object.fromEntries(s.order.map(u => [u, 0])),
      last: { text: `${this.nameOf(s.order[first])} goes first`, score: 0 }
    });
  }

  nameOf(uid) { return this.data.seats[uid]?.name || 'Player'; }
  get myTurn() { const g = this.data.game; return g?.phase === 'play' && g.order[g.turn] === this.uid; }

  move(kind, row = 0) {
    const g0 = this.data.game;
    if (!this.myTurn) return Promise.resolve(false);
    const dice = kind === 'keep' ? [] : rollDice(kind === 'roll' ? 1 : diceNeeded(g0)); // rolled once, never re-rolled on a retry
    return this.change(g => {
      const r = play(g, { kind, row }, dice);
      if (!r) return null;
      const who = this.nameOf(this.uid), rolled = dice.length ? ` rolled ${dice.join(' ')}` : ' kept 0';
      if (!r.done) return { ...g, ...r.turn, last: { text: who + rolled, score: 0 } };
      return this.endTurn({ ...g, lastRows: r.rows }, r, `${who}${rolled}: ${r.name}`);
    });
  }

  skip() {
    return this.change(g => g.phase === 'play' && this.endTurn(g, { score: 0 }, `${this.nameOf(g.order[g.turn])} was skipped`));
  }

  endTurn(g, r, text) {
    const uid = g.order[g.turn];
    g.scores[uid] += r.score;
    g.last = { text, score: r.score };
    const turn = (g.turn + 1) % g.order.length;
    const roundOver = turn === g.first;
    if (r.win || g.scores[uid] >= 100 || (roundOver && g.round >= g.rounds)) {
      const low = Math.min(...Object.values(g.scores));
      const winners = r.win ? [uid] : g.order.filter(u => g.scores[u] === low);
      g.phase = 'over';
      g.winner = winners.map(u => this.nameOf(u)).join(' and ');
      return g;
    }
    return { ...g, ...newTurn(), turn, round: g.round + (roundOver ? 1 : 0) };
  }

  async tap() {
    // Each device saves its own running count, so a tap re-sent after a dropped signal is never counted twice.
    this.tapsSent = Math.max(this.tapsSent, this.data.taps[this.uid] || 0) + 1;
    await set(this.path(`taps/${this.uid}`), this.tapsSent);
  }

  // One line per device: is it on the current move, and how long moves take to reach it.
  report() {
    const v = this.data.game?.v ?? 0, rows = [];
    for (const [uid, tabs] of Object.entries(this.data.seen)) for (const [tab, s] of Object.entries(tabs)) {
      const ms = [...(this.delays.get(`${uid}/${tab}`)?.values() || [])].sort((a, b) => a - b);
      rows.push({ uid, tab, name: s.name, on: s.on !== false, behind: Math.max(0, v - s.v), n: ms.length,
        typical: ms.length ? ms[ms.length >> 1] : null, worst: ms.length ? ms.at(-1) : null });
    }
    return rows;
  }

  leave() { clearInterval(this.watchdog); this.unsubs.forEach(u => u()); goOffline(this.db); }
}

// A robot is a full, separate device: its own sign-in and its own connection.
export class Robot {
  constructor(client, pace) { this.c = client; this.pace = pace; }
  async enter(code, name) {
    await this.c.signIn();
    await this.c.enter(code, name, { sit: true });
    this.c.onChange = () => this.step();
    this.timer = setInterval(() => this.step(), 1500);
  }
  async step() {
    const c = this.c, g = c.data.game;
    if (this.busy || !g || c.asleep) return;
    this.busy = true;
    try {
      if (g.phase === 'open' && !c.data.open[c.uid]) await c.rollOpening();
      else if (g.phase === 'open') await c.maybeBegin();
      else if (c.myTurn) {
        await new Promise(r => setTimeout(r, this.pace));
        const now = c.data.game;
        if (c.myTurn && now.stage === 'first') await c.move('first');
        else if (c.myTurn && now.stage === 'gamble') await c.move('gamble');
        else if (c.myTurn) {
          const { legalRows, counts } = await import('./engine.js');
          const n = counts(now.rows);
          await c.move('roll', legalRows(now).sort((a, b) => n[a] - n[b])[0]);
        }
      }
    } catch (e) { this.error = e; }
    this.busy = false;
    if (c.myTurn && c.data.game.v !== g.v) this.step();
  }
  stop() { clearInterval(this.timer); this.c.leave(); }
}
