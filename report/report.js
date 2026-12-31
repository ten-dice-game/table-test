import { api } from './config.js';
const $ = id => document.getElementById(id);
const store = { get(k) { try { return localStorage.getItem('td-report-' + k) || ''; } catch { return ''; } }, set(k, v) { try { localStorage.setItem('td-report-' + k, v); } catch { /* private window */ } } };
const random = () => [...crypto.getRandomValues(new Uint8Array(8))].map(b => b.toString(16).padStart(2, '0')).join('');
const picked = name => document.querySelector(`input[name=${name}]:checked`).value;

const key = (location.hash.match(/k=([A-Za-z0-9]+)/) || [])[1] || store.get('key');
let dev = store.get('dev'); if (!dev) { dev = random(); store.set('dev', dev); }
let voted = store.get('voted').split(',').filter(Boolean), reports = null, rid = random(), version = '';

// Picks the device and browser this page is open on. People can change it if it happened somewhere else.
function guessDevice() {
  const u = navigator.userAgent;
  $('device').value = /iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) || (/Mac/.test(u) && navigator.maxTouchPoints > 1) ? 'iPad' : /TV/.test(u) ? 'TV' : /Android/.test(u) ? (/Mobile/.test(u) ? 'Android phone' : 'Android tablet')
    : /Windows/.test(u) ? 'Windows PC' : /CrOS/.test(u) ? 'Chromebook' : /Mac/.test(u) ? 'Mac' : 'Other';
  $('browser').value = /SamsungBrowser/.test(u) ? 'Samsung Internet' : /Edg/.test(u) ? 'Edge' : /FxiOS|Firefox/.test(u) ? 'Firefox' : /CriOS|Chrome/.test(u) ? 'Chrome' : /Safari/.test(u) ? 'Safari' : 'Not sure';
}

const WHY = { key: 'This link isn’t right. Ask Evan for the bugs and ideas link again.', busy: 'Lots of reports are coming in. Wait a few minutes and try again.', full: 'The list is full. Tell Evan.' };
class Known extends Error {}
async function call(body) {
  const stop = AbortSignal.timeout(30000);
  // Plain text on purpose: Google scripts can't answer the check a browser makes before sending JSON.
  const r = await (body ? fetch(api, { method: 'POST', body: JSON.stringify({ k: key, ...body }), signal: stop }) : fetch(`${api}?k=${encodeURIComponent(key)}`, { signal: stop }));
  const out = await r.json();
  if (!out.ok) throw new Known(WHY[out.error] || 'That didn’t save. Try again.');
  return out;
}
const say = (el, text) => { el.textContent = text; el.hidden = !text; };

function words() {
  const bug = picked('type') === 'Bug';
  $('titleL').textContent = bug ? 'What went wrong?' : 'What’s your idea?';
  $('title').placeholder = bug ? 'Example: the dice froze on my turn' : 'Example: a rematch button';
  $('detailsL').textContent = bug ? 'What were you doing when it happened? (optional)' : 'Tell us more (optional)';
  $('oftenBox').hidden = $('deviceBox').hidden = !bug;
}

function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; }
const PAGE = 10, fresh = () => { shown = PAGE; draw(); };
let shown = PAGE, showDone = false;
// Finished ones stay on the page, folded away under the open ones, so anyone can say it still happens (Evan, 2026-12-31).
const isDone = r => ['Resolved', 'Confirmed', 'Didn’t Work'].includes(r.status), browsing = () => !$('status').value && !$('find').value.trim();
// Every word typed has to appear somewhere in the report.
function matches(r) {
  const words = $('find').value.toLowerCase().split(/\s+/).filter(Boolean), text = [r.id, r.title, r.details, r.note, r.from, r.device, r.status].join(' ').toLowerCase();
  return (!$('status').value || r.status === $('status').value) && words.every(w => text.includes(w));
}
const when = r => Date.parse(r.at) || 0, newest = (a, b) => when(b) - when(a) || b.i - a.i;
const ORDER = { new: newest, old: (a, b) => newest(b, a), same: (a, b) => b.same - a.same || newest(a, b) };
function statuses() {
  const was = $('status').value, all = [...new Set(reports.map(r => r.status))].sort();
  $('status').replaceChildren(new Option('All', ''), ...all.map(s => new Option(s, s)));
  $('status').value = all.includes(was) ? was : '';
}
function draw() {
  if (!reports) return;
  const type = picked('show'), found = reports.filter(matches), n = t => found.filter(r => r.type === t).length, plain = browsing();
  const left = t => (plain ? `(${found.filter(r => r.type === t && !isDone(r)).length} open)` : `(${n(t)})`);
  $('nBug').textContent = `Bugs ${left('Bug')}`; $('nIdea').textContent = `Ideas ${left('Idea')}`;
  const all = found.filter(r => r.type === type).sort(ORDER[$('sort').value]), open = all.filter(r => !isDone(r)), done = all.filter(isDone);
  const mine = plain && !showDone ? open : open.concat(done);
  if (!all.length) {
    const some = reports.some(r => r.type === type), other = type === 'Bug' ? 'Idea' : 'Bug';
    return $('list').replaceChildren(el('p', 'sub', !some ? (type === 'Bug' ? 'No bugs reported yet.' : 'No ideas yet.') : n(other) ? `Nothing here matches. Look under ${other === 'Idea' ? 'Ideas' : 'Bugs'}.` : 'Nothing matches. If it’s new, send it in.'));
  }
  $('list').replaceChildren(...(open.length ? [] : [el('p', 'sub', type === 'Bug' ? 'No open bugs right now.' : 'No open ideas right now.')]), ...mine.slice(0, shown).map(r => {
    const box = el('article', 'item'), day = new Date(r.at);
    box.append(el('h3', '', r.title));
    if (r.details) box.append(el('p', '', r.details));
    box.append(el('p', 'meta', [`${r.id}`, r.status, `from ${r.from}`, isNaN(day) ? '' : day.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }), type === 'Bug' && r.device, type === 'Bug' && r.often !== 'Not sure' && r.often].filter(Boolean).join(' · ')));
    if (r.note) box.append(el('p', 'note', r.note));
    const did = voted.includes(r.id), b = el('button', '', (did ? 'You said so too' : type === 'Bug' ? 'Happens to me too' : 'I want this too') + (r.same ? ` (${r.same})` : ''));
    b.type = 'button'; b.disabled = did;
    b.addEventListener('click', async () => {
      b.disabled = true;
      try { r.same = (await call({ do: 'same', id: r.id, dev })).same; voted.push(r.id); store.set('voted', voted.join(',')); draw(); }
      catch (e) { b.disabled = false; b.textContent = e instanceof Known ? e.message : 'Didn’t save. Tap to try again.'; }
    });
    box.append(b);
    return box;
  }));
  if (mine.length > shown) {
    const more = el('button', '', `Show ${Math.min(PAGE, mine.length - shown)} more`); more.type = 'button'; more.id = 'more';
    more.addEventListener('click', () => { const at = shown; shown += PAGE; draw(); const next = $('list').querySelectorAll('.item')[at]; next.tabIndex = -1; next.focus({ preventScroll: true }); });
    $('list').append(more);
  }
  if (plain && done.length && mine.length - (showDone ? done.length : 0) <= shown) {
    const fold = el('button', '', showDone ? 'Hide the finished ones' : type === 'Bug' ? `Show ${done.length} resolved. Still happening to you? Tell us there` : `Show ${done.length} finished`);
    fold.type = 'button'; fold.id = 'fold'; fold.setAttribute('aria-expanded', showDone);
    fold.addEventListener('click', () => { showDone = !showDone; const at = open.length; shown = showDone ? Math.max(PAGE, at + PAGE) : PAGE; draw(); const next = showDone && $('list').querySelectorAll('.item')[at]; if (next) { next.tabIndex = -1; next.focus({ preventScroll: true }); } });
    const first = $('list').querySelectorAll('.item')[open.length];
    if (first) first.before(fold); else $('list').append(fold);
  }
}
async function load() {
  try { reports = (await call()).reports.filter(r => r.id && r.title && r.status !== 'Test entry').map((r, i) => ({ ...r, i })); statuses(); store.set('key', key); draw(); }
  catch (e) {
    if (e instanceof Known && e.message === WHY.key) { $('page').hidden = true; return say($('stop'), WHY.key); }
    if (!reports) {
      const again = el('button', '', 'Try again'); again.type = 'button'; again.addEventListener('click', load);
      $('list').replaceChildren(el('p', 'sub', 'Couldn’t load the list. You can still send a report.'), again);
    }
  }
}

$('form').addEventListener('submit', async ev => {
  ev.preventDefault();
  say($('err'), ''); say($('done'), '');
  const type = picked('type'), title = $('title').value.trim(), from = $('from').value.trim();
  if (!title || !from) { say($('err'), title ? 'Add your name so we know who to ask.' : type === 'Bug' ? 'Tell us what went wrong first.' : 'Tell us your idea first.'); return $(title ? 'from' : 'title').focus(); }
  $('send').disabled = true; $('send').textContent = 'Sending…';
  try {
    const bug = type === 'Bug';
    const { id } = await call({ do: 'add', rid, type, title, details: $('details').value, from, often: bug ? $('often').value : '', device: bug ? [$('device').value, $('browser').value].filter(v => v !== 'Not sure').join(', ') : '', version });
    rid = random(); store.set('from', from); store.set('key', key);
    $('title').value = $('details').value = ''; $('often').selectedIndex = 0;
    say($('done'), `Sent, thank you. It’s ${id} on the list.`);
    document.querySelector(`input[name=show][value=${type}]`).checked = true;
    $('find').value = $('status').value = ''; $('sort').value = 'new'; shown = PAGE; // so the new one shows at the top
    load();
  } catch (e) { say($('err'), e instanceof Known ? e.message : 'Couldn’t send it. Check your connection and tap Send again. Your text is still here.'); }
  $('send').disabled = false; $('send').textContent = 'Send';
});
document.querySelectorAll('input[name=type]').forEach(i => i.addEventListener('change', () => { words(); say($('err'), ''); }));
document.querySelectorAll('input[name=show]').forEach(i => i.addEventListener('change', fresh));
$('find').addEventListener('input', fresh); $('status').addEventListener('change', fresh); $('sort').addEventListener('change', fresh);

if (!api) say($('stop'), 'This page isn’t switched on yet.');
else if (!key) say($('stop'), 'Open the full link Evan sent you. This address is missing its last part.');
else {
  $('page').hidden = false; $('from').value = store.get('from'); guessDevice(); words(); load();
  fetch('../game/test/version.json', { cache: 'no-store' }).then(r => r.json()).then(v => { version = String(v.version); }).catch(() => {});
}
