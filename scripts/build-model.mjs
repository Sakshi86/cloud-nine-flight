// Teaches the draft AI how fights go. It simulates thousands of random 3v3 fights with the real
// battle engine, then fits a small model with three kinds of numbers:
//   power[a]      how strong a fighter is on its own
//   pair[a][c]    how well two fighters do together on one team (synergy)
//   vs[a][b]      how much a beats b when they face each other (counters)
// Win chance for team A = logistic(sum of those numbers). The result goes to src/model.js.
// Run: node scripts/build-model.mjs [fights]
import { writeFileSync } from 'node:fs';
import { runBattle } from '../src/battle.js';
import { HERO_IDS } from '../src/heroes.js';
import { makeRng } from '../src/rng.js';

const N = +(process.argv[2] || 30000);
const H = HERO_IDS.length;
const rng = makeRng(20261230);
const pick6 = () => {
  const ids = [...Array(H).keys()];
  for (let i = H - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
  return ids.slice(0, 6);
};

console.log(`Simulating ${N} fights...`);
const t0 = Date.now();
const data = [];
for (let n = 0; n < N; n++) {
  const s = pick6();
  const A = s.slice(0, 3), B = s.slice(3);
  const r = runBattle(A.map(i => HERO_IDS[i]), B.map(i => HERO_IDS[i]), 1000 + n);
  data.push({ A, B, y: r.winner === 0 ? 1 : 0 });
}
console.log(`  done in ${((Date.now() - t0) / 1000).toFixed(1)}s`);

// Parameters, kept symmetric: pair[a][c] = pair[c][a], vs[a][b] = -vs[b][a].
const power = new Float64Array(H), pair = new Float64Array(H * H), vs = new Float64Array(H * H);
const pairs = (T, f) => { for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) f(T[i], T[j]); };
const score = ({ A, B }) => {
  let v = 0;
  for (const a of A) v += power[a];
  for (const b of B) v -= power[b];
  pairs(A, (a, c) => { v += pair[a * H + c]; });
  pairs(B, (a, c) => { v -= pair[a * H + c]; });
  for (const a of A) for (const b of B) v += vs[a * H + b];
  return v;
};
const sig = x => 1 / (1 + Math.exp(-x));

const split = Math.floor(N * 0.85);
const train = data.slice(0, split), test = data.slice(split);
const lr = 0.05, l2 = 2e-4, epochs = 400;
const m = { p: new Float64Array(H), q: new Float64Array(H * H), r: new Float64Array(H * H) };
const v2 = { p: new Float64Array(H), q: new Float64Array(H * H), r: new Float64Array(H * H) };
let step = 0;
function adam(param, grad, mm, vv) {
  const b1 = 0.9, b2 = 0.999;
  for (let i = 0; i < param.length; i++) {
    if (grad[i] === 0 && param[i] === 0) continue;
    mm[i] = b1 * mm[i] + (1 - b1) * grad[i];
    vv[i] = b2 * vv[i] + (1 - b2) * grad[i] * grad[i];
    const mh = mm[i] / (1 - b1 ** step), vh = vv[i] / (1 - b2 ** step);
    param[i] -= lr * mh / (Math.sqrt(vh) + 1e-8);
  }
}
for (let e = 0; e < epochs; e++) {
  const gp = new Float64Array(H), gq = new Float64Array(H * H), gr = new Float64Array(H * H);
  for (const d of train) {
    const g = (sig(score(d)) - d.y) / train.length;
    for (const a of d.A) gp[a] += g;
    for (const b of d.B) gp[b] -= g;
    pairs(d.A, (a, c) => { gq[a * H + c] += g; gq[c * H + a] += g; });
    pairs(d.B, (a, c) => { gq[a * H + c] -= g; gq[c * H + a] -= g; });
    for (const a of d.A) for (const b of d.B) { gr[a * H + b] += g; gr[b * H + a] -= g; }
  }
  for (let i = 0; i < H; i++) gp[i] += l2 * power[i];
  for (let i = 0; i < H * H; i++) { gq[i] += l2 * pair[i]; gr[i] += l2 * vs[i]; }
  step++;
  adam(power, gp, m.p, v2.p); adam(pair, gq, m.q, v2.q); adam(vs, gr, m.r, v2.r);
}
// center power so an "average" fighter is 0
const mean = power.reduce((s, x) => s + x, 0) / H;
for (let i = 0; i < H; i++) power[i] -= mean;

const evalSet = set => {
  let ll = 0, hit = 0;
  for (const d of set) { const p = sig(score(d)); ll -= d.y ? Math.log(p) : Math.log(1 - p); if ((p > 0.5) === !!d.y) hit++; }
  return { logloss: +(ll / set.length).toFixed(3), accuracy: +(hit / set.length).toFixed(3) };
};
const trainStats = evalSet(train), testStats = evalSet(test);
console.log('train', trainStats, 'held-out', testStats);

const r3 = x => Math.round(x * 1000) / 1000;
const out = {
  heroes: HERO_IDS,
  power: Object.fromEntries(HERO_IDS.map((h, i) => [h, r3(power[i])])),
  pair: Object.fromEntries(HERO_IDS.map((h, i) => [h, Object.fromEntries(HERO_IDS.map((k, j) => [k, i === j ? 0 : r3(pair[i * H + j])]))])),
  vs: Object.fromEntries(HERO_IDS.map((h, i) => [h, Object.fromEntries(HERO_IDS.map((k, j) => [k, i === j ? 0 : r3(vs[i * H + j])]))])),
  fights: N, heldOut: testStats,
};
writeFileSync(new URL('../src/model.js', import.meta.url),
  `// Made by scripts/build-model.mjs from ${N} simulated fights. Do not edit by hand.\n` +
  `// Held-out accuracy ${testStats.accuracy}, log loss ${testStats.logloss}.\n` +
  `export const MODEL = ${JSON.stringify(out)};\n`);
const top = HERO_IDS.map((h, i) => [h, power[i]]).sort((a, b) => b[1] - a[1]);
console.log('power', top.map(([h, p]) => `${h}:${p.toFixed(2)}`).join(' '));
