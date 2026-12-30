// The coach card shown after each fight: what decided it, who carried, and the one swap
// that would have changed the result the most (tested by replaying the real battle).
import { BY_ID } from './heroes.js';
import { simulate } from './evaluate.js';

// team 0 = player in every Battle the app runs
export function turningPoint(battle) {
  // the last moment the side that went on to win took the lead in health
  const w = battle.winner;
  let t = 0;
  for (let i = 1; i < battle.timeline.length; i++) {
    const [time, a, b] = battle.timeline[i];
    const [, pa, pb] = battle.timeline[i - 1];
    const lead = w === 0 ? a - b : b - a, prev = w === 0 ? pa - pb : pb - pa;
    if (lead > 0 && prev <= 0) t = time;
  }
  const kill = battle.events.find(e => e.type === 'kill' && e.t >= t - 1.5) || battle.events.find(e => e.type === 'kill');
  if (!kill) return { t, text: 'Neither side lost a fighter, so it came down to health left at the end.' };
  const k = battle.units[kill.src], v = battle.units[kill.dst];
  const mine = k.team === 0;
  return { t: kill.t, text: `${kill.t.toFixed(1)}s: ${mine ? 'your' : 'my'} ${k.name} took down ${mine ? 'my' : 'your'} ${v.name}.` };
}

export function mvp(battle) {
  const pool = battle.units.filter(u => u.team === battle.winner);
  const best = pool.reduce((a, b) => (b.dmgDone + b.healDone > a.dmgDone + a.healDone ? b : a));
  const parts = [`${Math.round(best.dmgDone)} damage`];
  if (best.healDone > 50) parts.push(`${Math.round(best.healDone)} healing`);
  if (best.kills) parts.push(`${best.kills} knockout${best.kills > 1 ? 's' : ''}`);
  return { uid: best.uid, name: best.name, team: best.team, text: parts.join(', ') };
}

// For the player's team: try every legal swap of one fighter and replay it `n` times.
export function bestSwap(P, A, bans, pool, n = 24) {
  const base = simulate(P, A, n, 77);
  let best = null;
  for (let i = 0; i < P.length; i++) for (const alt of pool) {
    if (P.includes(alt) || A.includes(alt) || bans.includes(alt)) continue;
    const team = P.slice(); team[i] = alt;
    const w = simulate(team, A, n, 77);
    if (!best || w > best.win) best = { out: P[i], in: alt, win: w };
  }
  if (!best || best.win <= base + 0.05) return { base, swap: null };
  return {
    base, swap: best,
    text: `Swap ${BY_ID[best.out].name} for ${BY_ID[best.in].name} and your team wins ${Math.round(best.win * 100)}% of replays, up from ${Math.round(base * 100)}%.`,
  };
}

// Points: winning earns more when the AI expected you to lose, and harder levels multiply it.
export function points({ won, predicted, mult = 1, hpLeft = 0 }) {
  const raw = won ? 100 + Math.round(200 * (1 - predicted)) : Math.round(40 * hpLeft);
  return Math.round(raw * mult);
}
