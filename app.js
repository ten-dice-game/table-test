import { firebaseConfig } from './firebase-config.js';
import { TableClient, Robot, MAX_SEATS } from './net.js';
import { counts, legalRows, diceNeeded } from './engine.js';

const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const PIPS = [[], [4], [2, 6], [2, 4, 6], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]];
const die = (n, anchor) => el('span', { className: anchor ? 'die anchor' : 'die' }, ...Array.from({ length: 9 }, (_, i) => el('i', { className: PIPS[n].includes(i) ? 'p' : '' })));

// On this computer only, ?emu=1 uses a practice copy of Firebase instead of the real one.
const query = new URLSearchParams(location.search);
const local = ['localhost', '127.0.0.1'].includes(location.hostname) && query.has('emu');
const emulator = local ? { auth: 9099, db: Number(query.get('db')) || 9000 } : null;
const config = local ? { apiKey: 'practice', projectId: 'demo-ten-dice', databaseURL: 'http://127.0.0.1:9000?ns=demo-ten-dice-default-rtdb' } : firebaseConfig;

const me = new TableClient(config, { emulator });
const robots = [];
let busy = false, note = '', lastTrip = null, queued = false;
window.tableTest = { me, robots }; // for reading results from the browser console

const draw = () => { if (!queued) { queued = true; setTimeout(() => { queued = false; render(); }, 0); } };
let settle;
me.onChange = () => {
  me.maybeBegin()?.catch(() => {});
  draw();
  clearTimeout(settle);
  settle = setTimeout(draw, 1600); // look again once a fresh move has had time to land
};

function showLine() {
  const on = me.connected;
  $('line').textContent = on ? 'Live' : 'Reconnecting';
  $('line').className = on ? 'on' : '';
}

async function act(fn) {
  if (busy) return;
  busy = true; note = ''; draw();
  const t = performance.now();
  try {
    const ok = await fn();
    if (ok === false) note = 'The table had already moved on, so that tap was ignored.';
    else lastTrip = Math.round(performance.now() - t);
  } catch (e) { note = `That did not go through (${e.code || e.message}). Try again.`; }
  busy = false; draw();
}
const button = (text, fn, main) => el('button', { textContent: text, className: main ? 'main' : '', disabled: busy, onclick: () => act(fn) });

function render() {
  showLine();
  const g = me.data.game;
  if (!g) return;
  const { seats, open, taps } = me.data, name = u => me.nameOf(u), host = g.host === me.uid;
  const isOn = u => Object.values(me.data.seen[u] || {}).some(s => s.on !== false);
  const current = g.order?.[g.turn];
  $('tcode').textContent = me.code;
  $('where').textContent = g.phase === 'play' ? `Round ${g.round} of ${g.rounds}` : '';

  $('status').textContent = {
    lobby: host ? 'Start when everyone has sat down' : 'Waiting for the table to start',
    open: g.order?.includes(me.uid) && !open[me.uid] ? 'Roll one die to see who goes first' : 'Waiting for the opening rolls',
    play: me.myTurn ? (g.stage === 'roll' ? 'Your turn. Pick a row to roll from' : 'Your turn') : `${name(current)}'s turn`,
    over: `Game over. ${g.winner} won`
  }[g.phase];

  const showRows = g.phase === 'over' ? g.lastRows || g.rows : g.stage === 'first' && g.lastRows ? g.lastRows : g.rows;
  const n = counts(showRows), can = me.myTurn ? legalRows(g) : [];
  $('board').replaceChildren(...[5, 4, 3, 2, 1, 0].map(i => {
    const lane = el('button', { className: can.includes(i) ? 'lane can' : 'lane', disabled: busy || !can.includes(i), onclick: () => act(() => me.move('roll', i)) },
      el('b', { textContent: i + 1 }), ...Array.from({ length: n[i] }, (_, k) => die(i + 1, k === 0)));
    lane.setAttribute('aria-label', `Row ${i + 1}, ${n[i]} dice`);
    return lane;
  }));

  const acts = [];
  if (g.phase === 'lobby' && host) acts.push(button(`Start with ${Object.keys(seats).length} players`, () => me.start(), true));
  if (g.phase === 'open' && g.order.includes(me.uid) && !open[me.uid]) acts.push(button('Roll one die', () => me.rollOpening(), true));
  if (me.myTurn && g.stage === 'first') acts.push(button('Roll all 10 dice', () => me.move('first'), true));
  if (me.myTurn && g.stage === 'gamble') acts.push(button(`Let it ride (roll ${diceNeeded(g)})`, () => me.move('gamble'), true), button('Keep 0', () => me.move('keep')));
  if (g.phase === 'play' && host && !me.myTurn && !isOn(current)) acts.push(button(`Skip ${name(current)}`, () => me.skip()));
  $('actions').replaceChildren(...acts);
  $('last').textContent = note || (g.last.text + (g.last.score ? `, ${g.last.score > 0 ? '+' : ''}${g.last.score}` : ''));

  const order = g.order || Object.keys(seats).sort((a, b) => seats[a].at - seats[b].at);
  $('players').replaceChildren(...order.map(u => el('li', { className: g.phase === 'play' && u === current ? 'now' : '' },
    el('span', { textContent: name(u) + (u === me.uid ? ' (you)' : '') }),
    el('em', { textContent: isOn(u) ? (g.phase === 'open' && open[u] ? `rolled ${open[u]}` : '') : 'away' }),
    el('span', { textContent: g.scores?.[u] ?? '' }))));

  $('taps').textContent = `${tapTotal()} at the table. Yours: ${taps[me.uid] || 0} of ${Math.max(me.tapsSent, taps[me.uid] || 0)} arrived`;
  const rows = me.report(), live = rows.filter(r => r.on), behind = live.filter(r => r.behind), fresh = Date.now() - me.shownAt < 1500;
  $('verdict').textContent = behind.length && !fresh ? `${live.length - behind.length} of ${live.length} connected screens show move ${g.v}` : behind.length ? `Move ${g.v} is on its way to ${live.length} screens` : `All ${live.length} connected screens show move ${g.v}`;
  $('verdict').className = behind.length && !fresh ? 'bad' : 'good';
  const time = ms => ms === null ? '' : `${(ms / 1000).toFixed(2)} s`;
  $('devices').replaceChildren(...rows.map(r => el('tr', {},
    el('td', { textContent: r.name + (r.tab === me.tab ? ' (this screen)' : '') }),
    el('td', { textContent: !r.on ? 'Away' : r.behind && !fresh ? `${r.behind} behind` : 'In step', className: !r.on || (r.behind && !fresh) ? 'bad' : 'good' }),
    el('td', { textContent: time(r.typical) }), el('td', { textContent: time(r.worst) }))));
  const w = me.wakes.at(-1);
  $('wakes').textContent = [lastTrip && `Your last action was saved in ${time(lastTrip)}.`, w && `After ${Math.round(w.away / 1000)} s away, this screen caught up in ${time(w.ms)}.`].filter(Boolean).join(' ');
  $('robotBox').hidden = g.phase !== 'lobby' && !robots.length;
  for (const b of ['robot1', 'robot5']) $(b).disabled = g.phase !== 'lobby' || order.length >= MAX_SEATS;
}

const tapTotal = () => Object.values(me.data.taps).reduce((a, b) => a + b, 0);

function results() {
  const g = me.data.game;
  return [`10 Dice table test, table ${me.code}, move ${g.v}, ${g.phase}`, `This screen: ${me.name}, ${navigator.userAgent}`,
    ...me.report().map(r => `${r.name}: ${r.on ? (r.behind ? `${r.behind} behind` : 'in step') : 'away'}, usual ${r.typical ?? '-'} ms, slowest ${r.worst ?? '-'} ms, ${r.n} moves`),
    `Taps: ${tapTotal()} at table, ${me.data.taps[me.uid] || 0} of ${me.tapsSent} from here`,
    `Wake-ups: ${me.wakes.map(w => `${Math.round(w.away / 1000)} s away, ${w.ms} ms to catch up`).join('; ') || 'none'}`].join('\n');
}
async function copy(btn, text) {
  const was = btn.textContent;
  try { await navigator.clipboard.writeText(text); btn.textContent = 'Copied'; setTimeout(() => { btn.textContent = was; }, 1500); }
  catch { prompt('Copy this:', text); }
}

async function go(code, sit, rounds) {
  const name = $('name').value.trim() || (sit ? 'Player' : 'Watcher');
  $('homeError').textContent = '';
  for (const b of $('home').querySelectorAll('button')) b.disabled = true;
  try {
    if (rounds) code = await me.createTable(rounds);
    await me.enter(code, name, { sit });
    try { localStorage.setItem('testName', name); } catch {}
    // The address remembers the seat, so a refresh goes straight back to the table.
    history.replaceState(null, '', `${location.search}#${code}${sit ? '' : '-watch'}`);
    sessionStorage.setItem('at', location.hash);
    $('home').hidden = true; $('table').hidden = false;
    if (!sit) navigator.wakeLock?.request('screen').catch(() => {});
    render();
  } catch (e) {
    $('home').hidden = false;
    $('homeError').textContent = e.code === 'PERMISSION_DENIED' ? 'Firebase refused that. Check the code, and that the rules were published.' : e.message;
  }
  for (const b of $('home').querySelectorAll('button')) b.disabled = false;
}

$('join').onclick = () => go($('code').value.trim().toUpperCase(), true);
$('watch').onclick = () => go($('code').value.trim().toUpperCase(), false);
$('open3').onclick = () => go(null, true, 3);
$('open10').onclick = () => go(null, true, 10);
$('share').onclick = e => copy(e.target, `${location.origin}${location.pathname}${location.search}#${me.code}`);
$('copy').onclick = e => copy(e.target, results());
$('tap').onclick = () => { me.tap().catch(() => {}); draw(); robots.forEach(r => r.c.tap().catch(() => {})); };
async function addRobots(n) {
  $('robotNote').textContent = 'Connecting';
  try {
    for (let i = 0; i < n && Object.keys(me.data.seats).length < MAX_SEATS; i++) {
      const r = new Robot(new TableClient(config, { emulator, robot: true }), 900);
      await r.enter(me.code, `Robot ${robots.length + 1}`);
      robots.push(r);
    }
    $('robotNote').textContent = `${robots.length} connected`;
  } catch (e) { $('robotNote').textContent = e.message; }
}
$('robot1').onclick = () => addRobots(1);
$('robot5').onclick = () => addRobots(5);

document.addEventListener('visibilitychange', () => document.hidden ? me.sleep() : me.wake());
addEventListener('pageshow', e => { if (e.persisted) me.wake(); });
addEventListener('online', () => me.redial());

if (!local && !firebaseConfig.apiKey) {
  $('home').hidden = false;
  $('line').textContent = 'Not set up';
  $('homeError').textContent = 'Firebase is not connected to this page yet.';
  $('home').querySelectorAll('button').forEach(b => { b.disabled = true; });
} else {
  try { $('name').value = localStorage.getItem('testName') || ''; } catch {}
  const [, code, watching] = location.hash.match(/^#([A-Z]{5})(-watch)?$/) || [];
  try {
    await me.signIn();
    $('line').textContent = 'Ready'; $('line').className = 'on';
    if (code) $('code').value = code;
    // Only a screen that was already at this table walks straight back in; a shared link asks for a name first.
    if (code && sessionStorage.getItem('at') === location.hash) await go(code, !watching);
    else $('home').hidden = false;
  } catch (e) { $('home').hidden = false; $('homeError').textContent = `Could not sign in (${e.code || e.message}).`; }
}
