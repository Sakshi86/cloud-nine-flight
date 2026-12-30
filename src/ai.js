// The AI drafter. It looks ahead through the rest of the draft (minimax with alpha-beta pruning),
// scoring each possible ending with the learned model, and explains its choice in plain words.
import { ORDER } from './draft.js';
import { score, simulate, reasons, sigmoid } from './evaluate.js';
import { BY_ID } from './heroes.js';

export const LEVELS = {
  rookie: { label: 'Rookie', depth: 1, noise: 1.2, mult: 1 },
  pro: { label: 'Pro', depth: 2, noise: 0.08, mult: 1.5 },
  cloud9: { label: 'Cloud9', depth: 3, noise: 0, mult: 2, finalSims: 40 },
};

// Value from the AI's side (positive = good for AI).
const value = (P, A) => score(A, P);

function search(draft, turn, P, A, bans, depth, alpha, beta) {
  if (turn >= ORDER.length || depth === 0) return value(P, A);
  const { side, type } = ORDER[turn];
  const pool = draft.filter(id => !bans.includes(id) && !P.includes(id) && !A.includes(id));
  const max = side === 'A';
  let best = max ? -Infinity : Infinity;
  // try the most promising first so pruning cuts more
  const ordered = orderMoves(pool, side, type, P, A);
  for (const id of ordered) {
    let v;
    if (type === 'ban') v = search(draft, turn + 1, P, A, [...bans, id], depth - 1, alpha, beta);
    else if (side === 'A') v = search(draft, turn + 1, P, [...A, id], bans, depth - 1, alpha, beta);
    else v = search(draft, turn + 1, [...P, id], A, bans, depth - 1, alpha, beta);
    if (max) { if (v > best) best = v; if (best > alpha) alpha = best; }
    else { if (v < best) best = v; if (best < beta) beta = best; }
    if (beta <= alpha) break;
  }
  return best;
}

// Quick one-step guess used to sort moves (and as the whole answer for a ban: ban what helps them most).
function quick(id, side, type, P, A) {
  if (type === 'ban') return side === 'A' ? -value([...P, id], A) : value(P, [...A, id]);
  return side === 'A' ? value(P, [...A, id]) : -value([...P, id], A);
}
function orderMoves(pool, side, type, P, A) {
  return pool.map(id => [id, quick(id, side, type, P, A)]).sort((x, y) => y[1] - x[1]).map(x => x[0]);
}

// Returns { id, why, edge } for the AI's turn in `draft` (a Draft instance).
export function aiMove(draft, level = 'pro', rng = Math.random) {
  const L = LEVELS[level] || LEVELS.pro;
  const { side, type } = draft.current;
  const noise = type === 'ban' && level !== 'rookie' ? 0 : L.noise;
  if (side !== 'A') throw new Error('Not the AI turn');
  const all = [...draft.available(), ...draft.bans, ...draft.P, ...draft.A];
  const pool = draft.available();
  const lastAiPick = type === 'pick' && draft.A.length === 2;
  let scored = pool.map(id => {
    const P = draft.P, A = type === 'pick' ? [...draft.A, id] : draft.A;
    const bans = type === 'ban' ? [...draft.bans, id] : draft.bans;
    return [id, search(all, draft.turn + 1, P, A, bans, L.depth - 1, -Infinity, Infinity)];
  });
  if (lastAiPick && L.finalSims) {
    // Cloud9 level: take the best few, guess your best answer to each, and play those fights out for real
    scored.sort((x, y) => y[1] - x[1]);
    scored = scored.slice(0, 4).map(([id]) => {
      const A = [...draft.A, id];
      const left = pool.filter(x => x !== id);
      const reply = left.reduce((b, x) => (score([...draft.P, x], A) > score([...draft.P, b], A) ? x : b));
      return [id, 0.5 - simulate([...draft.P, reply], A, L.finalSims, 31)];
    });
  }
  scored = scored.map(([id, v]) => [id, v + (noise ? (rng() - 0.5) * 2 * noise : 0)]);
  scored.sort((x, y) => y[1] - x[1]);
  const id = scored[0][0];
  return { id, why: level === 'rookie' && type === 'ban' ? `I banned ${BY_ID[id].name}.` : explain(id, type, draft), edge: Math.round((sigmoid(value(draft.P, type === 'pick' ? [...draft.A, id] : draft.A)) - 0.5) * 100) };
}

// Plain-English reason shown on screen, e.g. "Keelward: stops your Nightpin and pairs with my Quillfire."
export function explain(id, type, draft) {
  const name = BY_ID[id].name;
  if (type === 'ban') {
    const r = reasons(id, draft.P, draft.A).filter(x => x.kind === 'counter' || x.kind === 'pair');
    return r.length ? `I banned ${name}: it would ${r[0].kind === 'counter' ? `beat my ${BY_ID[r[0].hero].name}` : `pair too well with your ${BY_ID[r[0].hero].name}`}.`
      : `I banned ${name}: of the fighters left, it would help you most.`;
  }
  const r = reasons(id, draft.A, draft.P).filter(x => x.kind !== 'risk');
  const parts = [];
  for (const x of r.slice(0, 2)) {
    if (x.kind === 'counter') parts.push(`it beats your ${BY_ID[x.hero].name}`);
    if (x.kind === 'pair') parts.push(`it works well with my ${BY_ID[x.hero].name}`);
    if (x.kind === 'strong') parts.push('it\'s strong on its own');
  }
  // denial: would the player have wanted it?
  const deny = -score([...draft.P, id], draft.A) + score(draft.P, draft.A);
  if (parts.length === 1 && deny > 0.35) parts.push('and it keeps it away from you');
  if (!parts.length) return deny > 0.35 ? `I picked ${name} to keep it away from you.` : `I picked ${name} to round out my team.`;
  return `I picked ${name}: ${parts.join(', ')}.`;
}

// Hint for the player's own cards: which of the AI's fighters this one beats or fears.
export function cardHint(id, draft) {
  const r = reasons(id, draft.P, draft.A);
  const c = r.find(x => x.kind === 'counter'), k = r.find(x => x.kind === 'risk'), p = r.find(x => x.kind === 'pair');
  if (c) return { tone: 'good', text: `Beats ${BY_ID[c.hero].name}` };
  if (p) return { tone: 'good', text: `Pairs with ${BY_ID[p.hero].name}` };
  if (k) return { tone: 'bad', text: `Weak to ${BY_ID[k.hero].name}` };
  return null;
}
