// Turns body pose landmarks into game controls. Pure functions + a small stateful detector,
// so it can be unit-tested with made-up landmarks and no camera.
//
// Landmark indices follow MediaPipe Pose: 0 nose, 11/12 shoulders, 15/16 wrists.
// Coordinates are normalised (0..1), y grows downward, x is the raw (un-mirrored) camera image.

export const LM = { NOSE: 0, L_SHOULDER: 11, R_SHOULDER: 12, L_WRIST: 15, R_WRIST: 16 };

const visible = (p, min = 0.5) => p && (p.visibility === undefined || p.visibility >= min);

// Reduce one frame of landmarks to a few body measurements, or null if the player isn't in frame.
export function readBody(landmarks) {
  if (!landmarks) return null;
  const ls = landmarks[LM.L_SHOULDER], rs = landmarks[LM.R_SHOULDER];
  const lw = landmarks[LM.L_WRIST], rw = landmarks[LM.R_WRIST];
  if (!visible(ls) || !visible(rs)) return null;
  const sw = Math.hypot(ls.x - rs.x, ls.y - rs.y);
  if (sw < 0.04) return null; // too far away to read reliably
  const shoulderY = (ls.y + rs.y) / 2;
  const centerX = (ls.x + rs.x) / 2;
  // height of each wrist above the shoulder line, in shoulder widths (positive = above)
  const lUp = visible(lw, 0.3) ? (shoulderY - lw.y) / sw : null;
  const rUp = visible(rw, 0.3) ? (shoulderY - rw.y) / sw : null;
  const arms = [lUp, rUp].filter(v => v !== null);
  const armHeight = arms.length ? arms.reduce((a, b) => a + b, 0) / arms.length : null;
  return { centerX, shoulderWidth: sw, lUp, rUp, armHeight, bothArmsSeen: arms.length === 2 };
}

// Stateful detector: feed it frames, read lean / flaps / "wings up" from it.
export class FlapDetector {
  constructor(opts = {}) {
    this.upThreshold = opts.upThreshold ?? 0.35;     // wrists this far above shoulders = wings up
    this.downThreshold = opts.downThreshold ?? -0.25; // this far below = wings down
    this.maxStrokeMs = opts.maxStrokeMs ?? 900;       // slower than this is not a flap
    this.leanGain = opts.leanGain ?? 2.0;             // shoulder-widths of sideways step (or lean) for full turn
    this.mirror = opts.mirror ?? true;                // camera image is mirrored on screen
    this.reset();
  }

  reset() {
    this.phase = 'unknown';
    this.upAt = 0;
    this.peak = 0;
    this.pending = [];
    this.lean = 0;
    this.centerRef = null;
    this.present = false;
    this.lastSeen = -Infinity;
    this.wingsUpSince = null;
  }

  calibrateCenter(body) { if (body) this.centerRef = body.centerX; }

  update(body, nowMs) {
    if (!body) {
      this.present = false;
      this.wingsUpSince = null;
      return;
    }
    this.present = true;
    this.lastSeen = nowMs;

    // lean: sideways offset of the shoulders from where the player stood at the start
    const ref = this.centerRef ?? 0.5;
    let offset = (body.centerX - ref) / body.shoulderWidth / this.leanGain;
    if (this.mirror) offset = -offset;
    const target = Math.max(-1, Math.min(1, offset));
    this.lean += (target - this.lean) * 0.35; // smooth out jitter

    // "wings up" pose (both hands high) is used to start a round hands-free
    const high = body.bothArmsSeen && body.lUp > 1.0 && body.rUp > 1.0;
    if (high) { if (this.wingsUpSince === null) this.wingsUpSince = nowMs; }
    else this.wingsUpSince = null;

    // flap: arms go up past the shoulder line, then sweep down below it quickly
    const h = body.armHeight;
    if (h === null) return;
    if (h >= this.upThreshold) {
      if (this.phase !== 'up') { this.phase = 'up'; this.peak = h; }
      this.peak = Math.max(this.peak, h);
      this.upAt = nowMs;
    } else if (h <= this.downThreshold && this.phase === 'up') {
      const ms = nowMs - this.upAt;
      if (ms <= this.maxStrokeMs) {
        const sweep = this.peak - h;                    // in shoulder widths
        const speed = sweep / Math.max(0.08, ms / 1000); // widths per second
        const power = Math.max(0.4, Math.min(1.5, 0.5 + speed / 12));
        this.pending.push({ power });
      }
      this.phase = 'down';
    }
  }

  wingsUpHeldMs(nowMs) { return this.wingsUpSince === null ? 0 : nowMs - this.wingsUpSince; }

  // Flaps since the last call.
  takeFlaps() { const f = this.pending; this.pending = []; return f; }
}
