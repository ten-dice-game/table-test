window.TD = (() => {
  const RULES = 'v0.8', ROUNDS = 10, CAP = 100, F = [1, 2, 3, 4, 5, 6];
  let rnd = () => { const a = new Uint32Array(1); crypto.getRandomValues(a); return (a[0] % 6) + 1; };
  const setRnd = f => { rnd = f; };
  const roll = n => Array.from({length: n}, () => rnd());
  const counts = d => { const c = [0, 0, 0, 0, 0, 0, 0]; d.forEach(x => { c[x]++; }); return c; };
  const all6 = c => F.every(f => c[f] >= 1);
  const twin = c => (F.slice(0, 5).every(f => c[f] === 2) && c[6] === 0) || (F.slice(1).every(f => c[f] === 2) && c[1] === 0);
  const extras = c => F.reduce((s, f) => s + Math.max(0, c[f] - 1) * f, 0);
  const sum = d => d.reduce((a, b) => a + b, 0);
  const fmt = n => (n < 0 ? '−' + Math.abs(n) : String(n));
  const key = () => Math.random().toString(36).slice(2, 10);
  let clock = () => Date.now();
  const setClock = f => { clock = f; };
  const now = () => new Date(clock()).toISOString();
  // Two versions of the same game. Only the names (and the look, in the page) change; logged keys stay the same.
  // This code is public, so the original version's own names are not in it: they load from the group's private pack.
  const SKINS = {
    original: {label: 'Original', pentagon: 'Full Set', f93: 'Five Stack', twin: 'Ladder', fill: 'Leftovers', bushed: 'Jackpot', gamble: 'gamble', gambleV: 'gambled', rolloff: 'roll-off', cap: '100 cap'},
    generic: {label: 'Generic', pentagon: 'Full Set', f93: 'Five Stack', twin: 'Ladder', fill: 'Leftovers', bushed: 'Jackpot', gamble: 'Let It Ride', gambleV: 'let it ride on', rolloff: 'Zero Roll-off', cap: 'Bust'}
  };
  const setNames = n => { ['pentagon', 'f93', 'twin', 'fill', 'bushed'].forEach(k => { if (n && typeof n[k] === 'string') SKINS.original[k] = n[k]; }); };
  const names = g => SKINS[g && g.skin === 'generic' ? 'generic' : 'original'];
  // Saved text never holds the group's own names, because anyone can read a saved game. It says {fill} and so on, and told() fills in the name when it's shown.
  const PRIVATE = ['pentagon', 'f93', 'twin', 'fill', 'bushed'];
  const written = g => (g && g.skin === 'generic' ? SKINS.generic : {...SKINS.original, ...Object.fromEntries(PRIVATE.map(k => [k, `{${k}}`]))});
  const told = (text, g) => String(text == null ? '' : text).replace(/\{(pentagon|f93|twin|fill|bushed)\}/g, (_, k) => names(g)[k]);

  function evalFirst(c) {
    if (all6(c) && F.some(f => c[f] === 5)) return {result: 'bushed', score: 0};
    if (twin(c)) return {result: 'twin', score: -24};
    const big = F.filter(f => c[f] >= 5);
    if (big.length) {
      const hi = big.filter(f => f >= 5);
      if (hi.length) return {result: 'f93', num: Math.max(...hi), decide: true};
      return {result: 'f93', num: big[0], score: 0};
    }
    if (all6(c)) return {result: 'pentagon', score: 0};
    return null;
  }
  function evalMove(c, d) {
    if (c[d] >= 5) return d >= 5 ? {result: 'f93', num: d, decide: true} : {result: 'f93', num: d, score: 0};
    if (twin(c)) return {result: 'twin', score: -24};
    if (all6(c)) return {result: 'fill', score: extras(c)};
    return null;
  }

  /* ---------- scoring ---------- */
  const zeroed = g => new Set((g.rolloffs || []).filter(r => r.zeroedTurn != null).map(r => r.zeroedTurn));
  // Older games saved the instant win as a big negative score; it now always counts as 0.
  const eff = (g, i, z) => (z.has(i) || g.turns[i].result === 'bushed' ? 0 : g.turns[i].score);
  function totals(g) { const z = zeroed(g), t = g.seats.map(() => 0); g.turns.forEach((tn, i) => { if (t[tn.p] !== undefined) t[tn.p] += eff(g, i, z); }); return t; }
  function bests(g) { const z = zeroed(g), b = g.seats.map(() => null); g.turns.forEach((tn, i) => { const s = eff(g, i, z); if (b[tn.p] === null || s < b[tn.p]) b[tn.p] = s; }); return b; }
  function standings(g) {
    const t = totals(g), b = bests(g);
    const bw = g.endReason === 'bushed' ? g.winner : -1; // the instant win wins outright, whatever the totals say
    return g.seats.map((s, p) => ({p, name: s.name, total: t[p], best: b[p] ?? Infinity})).sort((a, c) => (c.p === bw) - (a.p === bw) || a.total - c.total || a.best - c.best);
  }
  function zeroStreak(g) {
    let from = g.streakFrom;
    if (from == null) { const last = (g.rolloffs || []).slice(-1)[0]; from = last ? g.turns.findIndex(t => t.round > last.round) : 0; if (from < 0) from = g.turns.length; }
    let n = 0;
    for (let i = g.turns.length - 1; i >= from && g.turns[i].score === 0; i--) n++;
    return n;
  }
  function log(g, k, text) { (g.log = g.log || []).push({k, text, round: g.round, at: now()}); if (g.log.length > 900) g.log.length = 900; }

  /* ---------- who may act ---------- */
  const who = w => (typeof w === 'string' ? {uid: w} : w || {});
  const controls = (s, w) => { w = who(w); return !!s && (s.ctl ? s.ctl === w.dev : s.id === w.uid || s.uid === w.uid); };
  const isHost = (g, w) => { w = who(w); return g.hostDev ? g.hostDev === w.dev : g.host === w.uid; };
  const canAct = (g, w) => g.status === 'playing' && !!g.seats[g.turnIdx] && (controls(g.seats[g.turnIdx], w) || isHost(g, w));

  /* ---------- roll-offs from per-player roll docs ----------
     docs: [{r, id, d, t}] for one roll-off. Opening escalates (round r rolls r dice); others always 1 die. */
  function deriveRolls(ids, docs, escalate) {
    const rounds = []; let live = ids.slice();
    for (let r = 1; r <= 40; r++) {
      const dice = escalate ? r : 1, got = live.map(id => docs.find(x => x.r === r && x.id === id)).filter(Boolean);
      const need = live.filter(id => !got.some(x => x.id === id));
      if (need.length) return {rounds, live, need, dice, round: r, winner: null, current: got};
      const m = Math.max(...got.map(x => x.t)), top = got.filter(x => x.t === m).map(x => x.id);
      rounds.push({dice, rolls: got.map(x => ({id: x.id, d: x.d, t: x.t}))});
      if (top.length === 1) return {rounds, live: [], need: [], dice, round: r, winner: top[0], current: []};
      live = top;
    }
    return {rounds, live, need: [], dice: 1, round: 40, winner: live[0], current: []};
  }
  // Auto roll-off used by tests and legacy paths: returns the same shape deriveRolls would.
  function autoRolls(ids, escalate) {
    const docs = []; let res;
    for (let k = 0; k < 60; k++) { res = deriveRolls(ids, docs, escalate); if (res.winner) return res; res.need.forEach(id => { const d = roll(res.dice); docs.push({r: res.round, id, d, t: sum(d)}); }); }
    return res;
  }

  /* ---------- table setup ---------- */
  function newGame(id, host, hostName, hostDev, skin) {
    return {id, rulesVersion: RULES, app: 'online-3', mode: 'online', skin: skin === 'original' ? 'original' : 'generic', createdAt: now(), host, hostName, hostDev: hostDev || null,
      status: 'lobby', order: [], openMode: 'roll', openEpoch: 1, seats: [], round: 1, turnIdx: 0, cur: null, turns: [], rolloffs: [], log: [], note: '', v: 1};
  }
  // seats: clockwise list. mode 'roll': winnerId goes first, then clockwise; 'choose': list order as given.
  function launch(g, seats, mode, opening) {
    if (g.status !== 'lobby' || seats.length < 3) return false;
    let order = seats;
    if (mode === 'roll') {
      const w = seats.findIndex(s => s.id === opening.winner); if (w < 0) return false;
      order = seats.slice(w).concat(seats.slice(0, w));
      const nm = id => (seats.find(s => s.id === id) || {}).name || '?';
      g.opening = {mode, first: opening.winner, firstName: nm(opening.winner), rounds: opening.rounds.map(r => ({dice: r.dice, rolls: r.rolls.map(x => ({id: x.id, name: nm(x.id), d: x.d, t: x.t}))}))};
      const parts = g.opening.rounds.map((r, i) => (i ? `tie, ${r.dice} dice: ` : '') + r.rolls.map(x => `${x.name} ${x.t}`).join(', '));
      log(g, 'open', `Opening roll: ${parts.join(' → ')}. ${g.opening.firstName} goes first.`);
    } else {
      g.opening = {mode: 'choose', first: seats[0].id, firstName: seats[0].name, rounds: []};
      log(g, 'open', `Order chosen by the table. ${seats[0].name} goes first.`);
    }
    g.clockwise = seats.map(s => ({...s})); g.seats = order.map(s => ({...s}));
    g.status = 'playing'; g.locked = true; g.round = 1; g.turnIdx = 0; g.startedAt = now();
    g.note = `Game on! Order: ${g.seats.map(s => s.name).join(' → ')}.`;
    log(g, 'start', g.note);
    return true;
  }

  /* ---------- a turn ---------- */
  function roll10(g, dice) {
    if (g.status !== 'playing' || g.cur || g.awaitPass || g.roShow) return false;
    const first = dice || roll(10), c = counts(first);
    g.cur = {first, c, blocked: null, moves: [], decide: null, dphase: null, land: null,
      before: {round: g.round, turnIdx: g.turnIdx, streakFrom: g.streakFrom ?? null, pendingRoundEnd: g.pendingRoundEnd ?? null, nRolloffs: (g.rolloffs || []).length}};
    const r = evalFirst(c);
    if (r) { if (r.decide) { g.cur.decide = r.num; g.cur.dphase = 'first'; } else endTurn(g, {...r, phase: 'first'}); }
    return true;
  }
  function move(g, f, d) {
    const cur = g.cur;
    if (g.status !== 'playing' || !cur || cur.decide || !(cur.c[f] >= 2) || cur.blocked === f) return false;
    d = d || rnd();
    const wasEmpty = cur.c[d] === 0;
    cur.c[f]--; cur.c[d]++;
    cur.blocked = wasEmpty ? null : d;
    cur.moves.push(f * 10 + d); cur.land = d;
    const r = evalMove(cur.c, d);
    if (r) { if (r.decide) { cur.decide = r.num; cur.dphase = 'mid'; } else endTurn(g, {...r, phase: 'mid'}); }
    return true;
  }
  function decide(g, gamble, dice) {
    const cur = g.cur;
    if (g.status !== 'playing' || !cur || !cur.decide) return false;
    const num = cur.decide, phase = cur.dphase;
    if (!gamble) { endTurn(g, {result: 'f93', num, score: 0, gamble: false, phase}); return true; }
    const n = cur.c[num] - 1, gdice = dice || roll(n);
    const score = new Set(gdice).size < n ? -sum(gdice) : sum(gdice);
    endTurn(g, {result: 'f93', num, gamble: true, gdice, score, phase});
    return true;
  }
  function describe(rec, name, g) {
    const N = written(g); let what = N[rec.result];
    if (rec.result === 'f93') what += ` in ${rec.num}s` + (rec.num >= 5 ? (rec.gamble ? `, ${N.gambleV} ${rec.gdice.join(' ')}` : ', kept the 0') : '');
    const how = rec.moves && rec.moves.length ? ` after ${rec.moves.length} single-die roll${rec.moves.length === 1 ? '' : 's'}` : ' on the first roll';
    return rec.result === 'bushed' ? `${name} rolled ${N.bushed} and wins the game!` : `${name}: ${what}${how} → ${fmt(rec.score)}`;
  }
  function endTurn(g, r) {
    const p = g.turnIdx, seat = g.seats[p], cur = g.cur || {};
    // An instant win. The turn scores nothing, so it never skews anyone's averages.
    const rec = {round: g.round, p, id: seat.id, result: r.result, phase: r.phase, num: r.num ?? null, gamble: r.gamble ?? null,
      gdice: r.gdice ?? null, first: cur.first || null, moves: cur.moves || [], final: cur.c ? cur.c.slice(1) : null, score: r.score ?? 0, at: now(), before: cur.before || null};
    g.turns.push(rec); g.cur = null; g.last = {i: g.turns.length - 1};
    g.awaitPass = {i: g.turns.length - 1, at: now()}; // everyone reviews the hand until the dice are passed
    g.note = describe(rec, seat.name, g); log(g, 'turn', g.note);
    if (r.result === 'bushed') return over(g, 'bushed', p);
    if (totals(g)[p] >= CAP) { log(g, 'cap', `${seat.name} reached ${CAP}. Game over.`); return finish(g, 'cap'); }
    g.turnIdx++;
    const roundEnd = g.turnIdx >= g.seats.length, streak = zeroStreak(g);
    if (streak >= g.seats.length) {
      g.status = 'rolloff'; g.pendingRoundEnd = roundEnd; g.ro = {key: 'ro' + key(), round: g.round, at: now()};
      log(g, 'zero', `${streak} zeros in a row: every player scored 0. ${names(g).rolloff === 'roll-off' ? 'Roll-off' : names(g).rolloff}! Everyone rolls one die.`);
    } else if (roundEnd) nextRound(g);
  }
  function nextRound(g) { if (g.round >= ROUNDS) return finish(g, 'rounds'); g.round++; g.turnIdx = 0; }

  /* ---------- all-zero roll-off ---------- */
  function resolveRolloff(g, roKey, res) {
    if (g.status !== 'rolloff' || (g.ro && roKey && g.ro.key !== roKey)) return false;
    const w = g.seats.findIndex(s => s.id === res.winner); if (w < 0) return false;
    const z = zeroed(g); let pick = null;
    g.turns.forEach((t, i) => { if (t.p === w && t.round < g.round && !z.has(i) && t.score > 0 && (pick === null || t.score > g.turns[pick].score)) pick = i; });
    g.rolloffs.push({round: g.round, key: roKey || null, rounds: res.rounds, winner: w, zeroedTurn: pick, removed: pick === null ? 0 : g.turns[pick].score, fromRound: pick === null ? null : g.turns[pick].round});
    g.roShow = {i: g.rolloffs.length - 1, at: now()}; // everyone sees the result before play goes on
    const nm = g.seats[w].name, rolls = res.rounds.map(r => r.rolls.map(x => `${(g.seats.find(s => s.id === x.id) || {}).name} ${x.t}`).join(', ')).join(' → re-roll: ');
    g.note = pick === null ? `${nm} won the roll-off (${rolls})${g.round === 1 ? '. Round 1: bragging rights only.' : ', but had no score above 0 to remove.'}`
      : `${nm} won the roll-off (${rolls}): their ${g.turns[pick].score} from round ${g.turns[pick].round} is now 0.`;
    log(g, 'rolloff', g.note);
    g.status = 'playing'; g.streakFrom = g.turns.length; delete g.ro;
    const roundEnd = g.pendingRoundEnd === undefined ? true : g.pendingRoundEnd; g.pendingRoundEnd = false;
    if (roundEnd) nextRound(g);
    return true;
  }
  const doRolloff = g => g.status === 'rolloff' && resolveRolloff(g, g.ro && g.ro.key, autoRolls(g.seats.map(s => s.id), false));

  /* ---------- end of game ---------- */
  function finish(g, reason) {
    const st = standings(g), lead = st.filter(x => x.total === st[0].total && x.best === st[0].best);
    if (lead.length > 1) {
      g.status = 'tiebreak'; g.tb = {key: 'tb' + key(), reason, players: lead.map(x => x.p), at: now()};
      log(g, 'tie', `Tie for the win between ${lead.map(x => x.name).join(' and ')} (same total and best turn). Roll-off: one die each.`);
      return;
    }
    over(g, reason, st[0].p);
  }
  function resolveTiebreak(g, tbKey, res) {
    if (g.status !== 'tiebreak' || (tbKey && g.tb && g.tb.key !== tbKey)) return false;
    const w = g.seats.findIndex(s => s.id === res.winner); if (w < 0) return false;
    g.tiebreak = {players: g.tb.players, rounds: res.rounds, winner: w};
    const reason = g.tb.reason; delete g.tb;
    log(g, 'tie', `${g.seats[w].name} won the tie-break roll-off.`);
    over(g, reason, w); return true;
  }
  const doTiebreak = g => g.status === 'tiebreak' && resolveTiebreak(g, g.tb.key, autoRolls(g.tb.players.map(p => g.seats[p].id), false));
  function over(g, reason, p) {
    g.status = 'over'; g.endReason = reason; g.winner = p; g.finishedAt = now();
    log(g, 'over', `${g.seats[p].name} wins! (${{bushed: written(g).bushed, cap: 'someone hit 100', rounds: 'after 10 rounds'}[reason] || reason})`);
  }

  /* ---------- host undo ---------- */
  function undoLast(g, by) {
    const t = g.turns[g.turns.length - 1];
    if (!t || !t.before || !['playing', 'rolloff', 'tiebreak', 'over'].includes(g.status)) return false;
    const b = t.before, nm = (g.seats[t.p] || {}).name || '?';
    g.turns.pop(); g.rolloffs.length = Math.min(g.rolloffs.length, b.nRolloffs);
    g.round = b.round; g.turnIdx = b.turnIdx; g.streakFrom = b.streakFrom; g.pendingRoundEnd = b.pendingRoundEnd;
    if (g.streakFrom == null) delete g.streakFrom; if (g.pendingRoundEnd == null) delete g.pendingRoundEnd;
    g.status = 'playing'; g.cur = null;
    ['ro', 'tb', 'winner', 'endReason', 'finishedAt', 'tiebreak', 'last', 'awaitPass', 'roShow'].forEach(k => { delete g[k]; });
    (g.undos = g.undos || []).push({at: now(), by: by || null, turn: t});
    g.note = `Host undid ${nm}’s turn from round ${t.round} (${written(g)[t.result]}, ${fmt(t.score)}). ${nm} rolls again.`;
    log(g, 'undo', g.note);
    return true;
  }

  /* ---------- leaving and ending early ---------- */
  // Nobody wins a game that is ended early, but the turns already played still count in the odds and player stats.
  function endEarly(g, by) {
    if (['over', 'abandoned'].includes(g.status)) return false;
    g.status = 'abandoned'; g.endedEarly = true; g.finishedAt = now(); g.cur = null;
    ['ro', 'tb', 'roShow', 'awaitPass'].forEach(k => { delete g[k]; });
    log(g, 'over', `${by} ended the game early. Nobody wins; the turns played still count in the stats.`); return true;
  }
  function setHost(g, uid, name, why) {
    if (g.host === uid || ['over', 'abandoned'].includes(g.status)) return false;
    log(g, 'undo', `${name} is the host now${why ? ' (' + why + ')' : ''}.`); g.host = g.hostDev = uid; g.hostName = name; return true;
  }
  // The same player on a new device takes their seat with them.
  function moveSeat(g, id, uid) { const s = g.seats.find(x => x.id === id); if (!s || s.ctl === uid) return false; s.ctl = uid; return true; }

  /* ---------- passing the dice ---------- */
  const PASS_ANYONE_MS = 20000;
  function canPass(g, w, nowMs) {
    if (!g.awaitPass) return false;
    const t = g.turns[g.awaitPass.i], s = t && g.seats[t.p];
    return controls(s, w) || isHost(g, w) || (nowMs || clock()) - Date.parse(g.awaitPass.at) > PASS_ANYONE_MS;
  }
  function pass(g) { if (!g.awaitPass) return false; delete g.awaitPass; return true; }
  // Close the roll-off result and carry on.
  // Each device taps "Got it"; play goes on once every device at the table has (or with no device list, at once).
  function ackRolloff(g, dev, need) {
    if (!g.roShow) return false;
    if (!dev) { delete g.roShow; return true; }
    const a = g.roShow.acks = g.roShow.acks || [];
    if (!a.includes(dev)) a.push(dev);
    if (!need || need.every(d => a.includes(d))) delete g.roShow;
    return true;
  }

  return {SKINS, names, told, ackRolloff, canPass, pass, PASS_ANYONE_MS, endEarly, setHost, moveSeat, setClock, setNames, now, RULES, ROUNDS, CAP, F, setRnd, roll, sum, counts, evalFirst, evalMove, totals, bests, standings, zeroed, zeroStreak, fmt,
    controls, isHost, canAct, deriveRolls, autoRolls, newGame, launch, roll10, move, decide, describe, resolveRolloff, doRolloff,
    finish, resolveTiebreak, doTiebreak, undoLast};
})();
