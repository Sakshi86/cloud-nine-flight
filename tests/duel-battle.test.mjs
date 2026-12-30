import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Battle, runBattle, MAX_TIME } from '../src/battle.js';
import { HERO_IDS, HEROES, BY_ID } from '../src/heroes.js';

test('same teams and seed give the same fight', () => {
  const a = runBattle(['ironbloom', 'quillfire', 'tidewell'], ['nightpin', 'glasswing', 'keelward'], 42);
  const b = runBattle(['ironbloom', 'quillfire', 'tidewell'], ['nightpin', 'glasswing', 'keelward'], 42);
  assert.equal(a.winner, b.winner);
  assert.equal(a.t, b.t);
  assert.deepEqual(a.events, b.events);
});

test('every fight ends with a winner within the time limit', () => {
  for (let s = 1; s <= 60; s++) {
    const ids = HERO_IDS.slice((s * 3) % 10, ((s * 3) % 10) + 6);
    const r = runBattle(ids.slice(0, 3), ids.slice(3), s);
    assert.ok(r.over);
    assert.ok(r.winner === 0 || r.winner === 1);
    assert.ok(r.t <= MAX_TIME + 0.001);
  }
});

test('step() is safe to call after the fight is over', () => {
  const b = new Battle(['voltlance', 'ashfang', 'grindle'], ['mossback', 'halvard', 'aegisong'], 3).run();
  assert.deepEqual(b.step(), []);
});

test('fighters have original names and a card description', () => {
  assert.equal(HEROES.length, 16);
  for (const h of HEROES) { assert.ok(h.name && h.text.length > 10); assert.equal(BY_ID[h.id], h); }
  assert.equal(new Set(HEROES.map(h => h.name)).size, 16);
});

test('counters come from the rules: peel beats divers, long range sees stealth', () => {
  const wr = (A, B, n = 30) => { let w = 0; for (let i = 0; i < n; i++) if (runBattle(A, B, 100 + i).winner === 0) w++; return w / n; };
  assert.ok(wr(['keelward', 'quillfire', 'tidewell'], ['nightpin', 'glasswing', 'ashfang']) > 0.5);
  assert.ok(wr(['longwatch', 'ironbloom', 'aegisong'], ['duskmoth', 'voltlance', 'quillfire']) > 0.5);
});
