// Win-chance estimates for a draft, from the model learned in scripts/build-model.mjs.
// Teams can be partly picked: an empty slot counts as an average fighter.
import { MODEL } from './model.js';
import { runBattle } from './battle.js';

export const sigmoid = x => 1 / (1 + Math.exp(-x));

// Logit that team A beats team B.
export function score(A, B) {
  let v = 0;
  for (const a of A) v += MODEL.power[a];
  for (const b of B) v -= MODEL.power[b];
  for (let i = 0; i < A.length; i++) for (let j = i + 1; j < A.length; j++) v += MODEL.pair[A[i]][A[j]];
  for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) v -= MODEL.pair[B[i]][B[j]];
  for (const a of A) for (const b of B) v += MODEL.vs[a][b];
  return v;
}

export const winChance = (A, B) => sigmoid(score(A, B));

// Plays the real battle `n` times with different seeds. Used once both teams are full.
export function simulate(A, B, n = 60, seed0 = 7) {
  let w = 0;
  for (let i = 0; i < n; i++) if (runBattle(A, B, seed0 + i * 104729).winner === 0) w++;
  return w / n;
}

// Why a pick is good for `mine` against `theirs`: each reason has a size in win-chance points.
export function reasons(pick, mine, theirs) {
  const base = score(mine, theirs);
  const pts = d => Math.round((sigmoid(base + d) - sigmoid(base)) * 100);
  const out = [];
  for (const b of theirs) {
    const d = MODEL.vs[pick][b];
    if (d > 0.15) out.push({ kind: 'counter', hero: b, pts: pts(d) });
    if (d < -0.25) out.push({ kind: 'risk', hero: b, pts: pts(d) });
  }
  for (const a of mine) {
    const d = MODEL.pair[pick][a];
    if (d > 0.15) out.push({ kind: 'pair', hero: a, pts: pts(d) });
  }
  if (MODEL.power[pick] > 0.1) out.push({ kind: 'strong', hero: pick, pts: pts(MODEL.power[pick]) });
  return out.sort((x, y) => Math.abs(y.pts) - Math.abs(x.pts));
}
