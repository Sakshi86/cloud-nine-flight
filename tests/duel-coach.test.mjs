import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runBattle } from '../src/battle.js';
import { turningPoint, mvp, bestSwap, points } from '../src/coach.js';
import { addResult, loadBoard, callSign } from '../src/leaderboard.js';
import { HERO_IDS } from '../src/heroes.js';

test('coach card explains the fight', () => {
  const b = runBattle(['ironbloom', 'quillfire', 'tidewell'], ['nightpin', 'glasswing', 'keelward'], 4);
  assert.ok(turningPoint(b).text.length > 10);
  const m = mvp(b); assert.equal(m.team, b.winner); assert.ok(m.text.includes('damage'));
});

test('best swap only suggests fighters that were free and really helps', () => {
  const P = ['ironbloom', 'quillfire', 'tidewell'], A = ['nightpin', 'glasswing', 'keelward'], bans = ['halvard', 'aegisong'];
  const s = bestSwap(P, A, bans, HERO_IDS, 12);
  if (s.swap) {
    assert.ok(!A.includes(s.swap.in) && !bans.includes(s.swap.in) && !P.includes(s.swap.in));
    assert.ok(s.swap.win > s.base);
  }
});

test('upsets and harder levels score more', () => {
  assert.ok(points({ won: true, predicted: 0.2 }) > points({ won: true, predicted: 0.8 }));
  assert.ok(points({ won: true, predicted: 0.5, mult: 2 }) > points({ won: true, predicted: 0.5 }));
  assert.ok(points({ won: false, predicted: 0.5, hpLeft: 0.3 }) < points({ won: true, predicted: 0.9 }));
});

test('leaderboard keeps today\'s top 10 on the device', () => {
  const mem = new Map();
  const st = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v), removeItem: k => mem.delete(k) };
  for (let i = 0; i < 12; i++) addResult({ name: callSign(), score: i * 10, level: 'pro', won: true }, st);
  const b = loadBoard(st);
  assert.equal(b.length, 10); assert.equal(b[0].score, 110);
  assert.equal(addResult({ name: 'X', score: 1, level: 'pro' }, st), null);
});
