// Turn rules for the test table. No network code in here.
// A turn is { rows, blk, stage }: rows holds how many dice sit on 1..6
// (base 36, so ten of a kind is "a"), blk is the row that can't be rolled.
export const SIDES = 6;
export const newTurn = () => ({ rows: '000000', blk: -1, stage: 'first' });
export const counts = rows => [...rows].map(c => parseInt(c, 36));
const pack = c => c.map(n => n.toString(36)).join('');

export function rollDice(n) {
  const out = [], buf = new Uint8Array(1);
  while (out.length < n) {
    crypto.getRandomValues(buf);
    if (buf[0] < 252) out.push(buf[0] % 6 + 1); // 252 keeps every face equally likely
  }
  return out;
}

const isLadder = c => ['222220', '022222'].includes(pack(c));
const end = (name, score, win = false) => ({ done: true, name, score, win });

function fiveOfAKind(c, turn) {
  const five = c.findLastIndex(n => n >= 5);
  if (five < 0) return null;
  if (five >= 4) return { done: false, turn: { ...turn, stage: 'gamble', blk: five } };
  return end('Five Stack', 0);
}

export const legalRows = turn => turn.stage !== 'roll' ? [] :
  counts(turn.rows).flatMap((n, i) => n >= 2 && i !== turn.blk ? [i] : []);
export const diceNeeded = turn =>
  turn.stage === 'first' ? 10 : turn.stage === 'gamble' ? counts(turn.rows)[turn.blk] - 1 : 1;

// Returns { done:false, turn } or { done:true, rows, name, score, win }, or null if not allowed.
export function play(turn, move, dice) {
  const c = counts(turn.rows);
  const finish = r => r && (r.done ? { ...r, rows: pack(c) } : r);
  if (turn.stage === 'first' && move.kind === 'first') {
    dice.forEach(d => c[d - 1]++);
    const next = { rows: pack(c), blk: -1, stage: 'roll' };
    const full = c.every(n => n > 0);
    if (full && c.includes(5)) return finish(end('Jackpot', 0, true));
    if (isLadder(c)) return finish(end('Ladder', -24));
    return finish(fiveOfAKind(c, next) || (full ? end('Full Set', 0) : { done: false, turn: next }));
  }
  if (turn.stage === 'roll' && move.kind === 'roll' && legalRows(turn).includes(move.row)) {
    const land = dice[0] - 1;
    c[move.row]--;
    const anchor = c[land] === 0;
    c[land]++;
    const next = { rows: pack(c), blk: anchor ? -1 : land, stage: 'roll' };
    if (c.every(n => n > 0)) return finish(end('Leftovers', c.reduce((s, n, i) => s + (n - 1) * (i + 1), 0)));
    if (isLadder(c)) return finish(end('Ladder', -24));
    return finish(fiveOfAKind(c, next) || { done: false, turn: next });
  }
  if (turn.stage === 'gamble' && move.kind === 'keep') return finish(end('Five Stack', 0));
  if (turn.stage === 'gamble' && move.kind === 'gamble') {
    const sum = dice.reduce((a, b) => a + b, 0);
    return finish(end('Let It Ride', new Set(dice).size < dice.length ? -sum : sum));
  }
  return null;
}
