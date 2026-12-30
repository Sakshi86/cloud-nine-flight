import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRound, step, summary, autopilot } from '../flight/js/sim.js';

function play(seed, flapsPerSecond, steer = true) {
  const r = createRound(seed);
  const dt = 1 / 60; let acc = 0;
  while (!r.over) {
    const a = autopilot(r, flapsPerSecond);
    acc += flapsPerSecond * dt; const flaps = [];
    while (acc >= 1) { acc -= 1; flaps.push({ power: 1 }); }
    step(r, dt, { lean: steer ? a.lean : 0, flaps });
    r.events.length = 0;
  }
  return summary(r);
}

test('a round always ends after 60 seconds', () => {
  const r = createRound(1);
  for (let i = 0; i < 60 * 61; i++) step(r, 1 / 60, { lean: 0, flaps: [] });
  assert.equal(r.over, true);
  assert.equal(r.time, 60);
});

test('same seed and inputs give the same result', () => {
  assert.deepEqual(play(7, 2), play(7, 2));
});

test('even gentle flapping takes off (booth friendly)', () => {
  assert.ok(play(3, 0.8).altitude > 300);
});

test('harder flapping climbs higher', () => {
  const a = play(5, 1.2).altitude, b = play(5, 2).altitude;
  assert.ok(b > a * 1.5, `${a} vs ${b}`);
});

test('a strong, well-steered player can reach Cloud Nine', () => {
  const s = play(42, 2.5);
  assert.equal(s.reachedCloudNine, true);
});

test('steering through rings scores far more than flying straight', () => {
  assert.ok(play(9, 2, true).score > play(9, 2, false).score * 2);
});

test('the bird never goes below the ground', () => {
  const r = createRound(2);
  for (let i = 0; i < 600; i++) { step(r, 1 / 60, { lean: 0, flaps: [] }); assert.ok(r.player.alt >= 0); }
});
