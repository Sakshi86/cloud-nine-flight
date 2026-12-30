// Prints each fighter's average win rate against every other fighter (same filler teammates).
import { winRate } from '../src/battle.js';
import { HERO_IDS } from '../src/heroes.js';
const F = ['recruit', 'archer'];
const n = +(process.argv[2] || 24);
const M = {};
for (const a of HERO_IDS) { M[a] = {}; for (const b of HERO_IDS) M[a][b] = a === b ? 0.5 : null; }
for (let i = 0; i < HERO_IDS.length; i++) for (let j = i + 1; j < HERO_IDS.length; j++) {
  const a = HERO_IDS[i], b = HERO_IDS[j];
  const w = (winRate([a, ...F], [b, ...F], n, 11) + (1 - winRate([b, ...F], [a, ...F], n, 13))) / 2;
  M[a][b] = w; M[b][a] = 1 - w;
}
const rows = HERO_IDS.map(a => [a, HERO_IDS.reduce((s, b) => s + M[a][b], 0) / HERO_IDS.length]);
rows.sort((x, y) => y[1] - x[1]);
for (const [a, p] of rows) {
  const best = HERO_IDS.filter(b => b !== a).sort((x, y) => M[a][y] - M[a][x]);
  console.log(a.padEnd(10), p.toFixed(2), ' beats', best.slice(0, 3).map(b => `${b}:${M[a][b].toFixed(2)}`).join(' '), ' loses', best.slice(-3).map(b => `${b}:${M[a][b].toFixed(2)}`).join(' '));
}
