import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readBody, FlapDetector, LM } from '../flight/js/gesture.js';

// Build a fake MediaPipe landmark array for a player standing at centerX with arms at armUp shoulder-widths.
function pose({ centerX = 0.5, armUp = 0, sw = 0.2, shoulderY = 0.4 } = {}) {
  const lm = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0.1 }));
  lm[LM.L_SHOULDER] = { x: centerX + sw / 2, y: shoulderY, visibility: 0.99 };
  lm[LM.R_SHOULDER] = { x: centerX - sw / 2, y: shoulderY, visibility: 0.99 };
  lm[LM.L_WRIST] = { x: centerX + sw, y: shoulderY - armUp * sw, visibility: 0.9 };
  lm[LM.R_WRIST] = { x: centerX - sw, y: shoulderY - armUp * sw, visibility: 0.9 };
  return lm;
}

test('readBody returns null when nobody is in frame', () => {
  assert.equal(readBody(null), null);
  const lm = pose(); lm[LM.L_SHOULDER].visibility = 0.1;
  assert.equal(readBody(lm), null);
});

test('readBody measures arm height in shoulder widths', () => {
  const b = readBody(pose({ armUp: 1.5 }));
  assert.ok(Math.abs(b.armHeight - 1.5) < 1e-9);
  assert.equal(b.bothArmsSeen, true);
});

test('a quick up-then-down sweep counts as one flap', () => {
  const d = new FlapDetector();
  let t = 0;
  for (const a of [0, 0.6, 1.0, 0.5, 0, -0.5, -0.6]) { d.update(readBody(pose({ armUp: a })), t); t += 60; }
  const flaps = d.takeFlaps();
  assert.equal(flaps.length, 1);
  assert.ok(flaps[0].power >= 0.4 && flaps[0].power <= 1.5);
  assert.equal(d.takeFlaps().length, 0, 'flaps are drained once read');
});

test('a slow arm lowering is not a flap', () => {
  const d = new FlapDetector();
  d.update(readBody(pose({ armUp: 1 })), 0);
  d.update(readBody(pose({ armUp: -0.6 })), 2000);
  assert.equal(d.takeFlaps().length, 0);
});

test('three strokes give three flaps', () => {
  const d = new FlapDetector();
  let t = 0;
  for (let i = 0; i < 3; i++) for (const a of [1, 0.2, -0.5]) { d.update(readBody(pose({ armUp: a })), t); t += 80; }
  assert.equal(d.takeFlaps().length, 3);
});

test('stepping to your right leans the bird right on a mirrored screen', () => {
  const d = new FlapDetector();
  d.calibrateCenter(readBody(pose({ centerX: 0.5 })));
  // the player's right is the camera's left (smaller x)
  for (let i = 0; i < 20; i++) d.update(readBody(pose({ centerX: 0.25 })), i * 33);
  assert.ok(d.lean > 0.5, `lean was ${d.lean}`);
});

test('holding both wings high is tracked for the hands-free start', () => {
  const d = new FlapDetector();
  d.update(readBody(pose({ armUp: 1.4 })), 0);
  d.update(readBody(pose({ armUp: 1.4 })), 1200);
  assert.equal(d.wingsUpHeldMs(1200), 1200);
  d.update(readBody(pose({ armUp: 0 })), 1300);
  assert.equal(d.wingsUpHeldMs(1300), 0);
});
