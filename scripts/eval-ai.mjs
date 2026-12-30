// How often each AI level actually wins (in the real battle) against a random drafter and against a greedy one.
import { Draft } from '../src/draft.js';
import { aiMove } from '../src/ai.js';
import { simulate, winChance } from '../src/evaluate.js';
import { makeRng } from '../src/rng.js';
const games = +(process.argv[2] || 30);
for (const opp of ['random', 'greedy']) for (const lvl of ['rookie', 'pro', 'cloud9']) {
  const rng = makeRng(99);
  let real = 0, pred = 0;
  for (let g = 0; g < games; g++) {
    const d = new Draft();
    while (!d.done) {
      if (d.current.side === 'P') {
        const av = d.available();
        if (opp === 'random') d.apply(av[Math.floor(rng() * av.length)]);
        else {
          const t = d.current.type;
          const best = av.map(id => [id, t === 'ban' ? -winChance(d.P, [...d.A, id]) : winChance([...d.P, id], d.A)]).sort((a, b) => b[1] - a[1])[0][0];
          d.apply(best);
        }
      } else d.apply(aiMove(d, lvl, rng).id);
    }
    real += 1 - simulate(d.P, d.A, 40, 5 + g);
    pred += 1 - winChance(d.P, d.A);
  }
  console.log(`${lvl.padEnd(7)} vs ${opp.padEnd(6)} real AI win ${(real / games * 100).toFixed(0)}%  model said ${(pred / games * 100).toFixed(0)}%`);
}
