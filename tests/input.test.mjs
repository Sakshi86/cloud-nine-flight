import test from 'node:test';
import assert from 'node:assert/strict';
import { HybridInput } from '../flight/js/input.js';

const fake = (out) => ({ poll: () => out, calibrate() {}, resetRound() {} });

test('camera mode still accepts taps: flaps from both sources are merged', () => {
  const cam = fake({ present: true, lean: 0.2, flaps: [{ power: 1.2 }], wingsUpMs: 0, landmarks: [] });
  const touch = fake({ present: true, lean: 0, flaps: [{ power: 1 }], wingsUpMs: 0, landmarks: null });
  const out = new HybridInput(cam, touch).poll(1000);
  assert.equal(out.flaps.length, 2);
  assert.equal(out.bodyPresent, true);
});

test('touch and hold can start a round when no body is in view', () => {
  const cam = fake({ present: false, lean: 0.9, flaps: [], wingsUpMs: 0, landmarks: null });
  const touch = fake({ present: true, lean: -0.3, flaps: [], wingsUpMs: 1100, landmarks: null });
  const out = new HybridInput(cam, touch).poll(1000);
  assert.equal(out.wingsUpMs, 1100);
  assert.equal(out.present, true);
  assert.equal(out.bodyPresent, false);
  assert.equal(out.lean, -0.3); // camera lean ignored when nobody is tracked
});
