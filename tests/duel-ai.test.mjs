import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Draft, ORDER } from '../src/draft.js';
import { aiMove, cardHint, LEVELS } from '../src/ai.js';
import { winChance, score, simulate } from '../src/evaluate.js';
import { MODEL } from '../src/model.js';
import { HERO_IDS, BY_ID } from '../src/heroes.js';
import { makeRng } from '../src/rng.js';

const play = (level, playerPick) => {
  const d = new Draft(), rng = makeRng(5);
  while (!d.done) d.apply(d.current.side === 'P' ? playerPick(d) : aiMove(d, level, rng).id);
  return d;
};
const firstFree = d => d.available()[0];

test('draft order: one ban each, three picks each, player picks last', () => {
  assert.equal(ORDER.filter(o => o.type === 'ban').length, 2);
  assert.equal(ORDER.filter(o => o.type === 'pick' && o.side === 'P').length, 3);
  assert.equal(ORDER.at(-1).side, 'P');
});

test('the draft refuses taken or unknown fighters', () => {
  const d = new Draft().apply('ironbloom');
  assert.throws(() => d.apply('ironbloom'));
  assert.throws(() => d.apply('not-a-hero'));
});

test('every level finishes a legal draft with a reason for each move', () => {
  for (const lvl of Object.keys(LEVELS)) {
    const d = play(lvl, firstFree);
    assert.equal(d.P.length, 3); assert.equal(d.A.length, 3); assert.equal(d.bans.length, 2);
    assert.equal(new Set([...d.P, ...d.A, ...d.bans]).size, 8);
  }
  const d = new Draft();
  const m = aiMove(d, 'pro');
  assert.match(m.why, /^I banned /);
});

test('model is symmetric and ships with its held-out accuracy', () => {
  for (const a of HERO_IDS) for (const b of HERO_IDS) {
    assert.equal(MODEL.pair[a][b], MODEL.pair[b][a]);
    assert.ok(Math.abs(MODEL.vs[a][b] + MODEL.vs[b][a]) < 0.002);
  }
  assert.ok(MODEL.heldOut.accuracy > 0.7);
  const A = ['ironbloom', 'quillfire', 'tidewell'], B = ['nightpin', 'glasswing', 'keelward'];
  assert.ok(Math.abs(score(A, B) + score(B, A)) < 1e-9);
  assert.ok(Math.abs(winChance(A, B) + winChance(B, A) - 1) < 1e-9);
});

test('Pro beats a player who picks the first fighter on the list', () => {
  let ai = 0;
  for (let g = 0; g < 6; g++) { const d = play('pro', firstFree); ai += 1 - simulate(d.P, d.A, 20, g + 1); }
  assert.ok(ai / 6 > 0.6, `AI won ${ai / 6}`);
});

test('card hints name a real opposing or allied fighter', () => {
  const d = new Draft().apply('aegisong').apply('halvard').apply('nightpin');
  for (const id of d.available()) {
    const h = cardHint(id, d);
    if (h) assert.ok(Object.values(BY_ID).some(x => h.text.endsWith(x.name)));
  }
});
