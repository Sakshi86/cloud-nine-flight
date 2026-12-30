import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addResult, loadBoard, clearBoard, callSign } from '../flight/js/leaderboard.js';

function memStore() { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k) }; }

test('keeps the top 10 in score order and reports rank', () => {
  const s = memStore();
  for (let i = 1; i <= 12; i++) addResult({ name: `P${i}`, score: i * 100, layer: 1 }, s);
  const b = loadBoard(s);
  assert.equal(b.length, 10);
  assert.equal(b[0].score, 1200);
  assert.equal(addResult({ name: 'Low', score: 5, layer: 0 }, s), null);
  assert.equal(addResult({ name: 'Top', score: 9999, layer: 9 }, s), 1);
});

test('clearing empties the board', () => {
  const s = memStore();
  addResult({ name: 'A', score: 1, layer: 0 }, s);
  clearBoard(s);
  assert.deepEqual(loadBoard(s), []);
});

test('call signs are three words', () => {
  assert.equal(callSign(() => 0.5).split(' ').length, 3);
});
