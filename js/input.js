// Input sources. Each one exposes the same shape every frame:
//   { present, lean, flaps: [{power}], wingsUpMs, landmarks }
import { readBody, FlapDetector } from './gesture.js';

// MediaPipe is bundled in /vendor and the model in /models, so the booth works without a CDN.
const MP_BASE = new URL('../vendor/mediapipe', import.meta.url).href;
const POSE_MODEL = new URL('../models/pose_landmarker_lite.task', import.meta.url).href;

export class CameraError extends Error {
  constructor(code) { super(code); this.code = code; }
}

function withTimeout(promise, ms, code) {
  return Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new CameraError(code)), ms))]);
}

// Hands-free camera control. Video frames are processed on this device only and never uploaded.
export class CameraInput {
  constructor(videoEl) {
    this.video = videoEl;
    this.detector = new FlapDetector();
    this.landmarks = null;
    this.lastVideoTime = -1;
    this.ready = false;
  }

  async start(onStatus = () => {}) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new CameraError('no-camera-api');
    }
    onStatus('Asking for the camera…');
    let stream;
    try {
      stream = await withTimeout(navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false,
      }), 20000, 'camera-timeout');
    } catch (err) {
      throw err instanceof CameraError ? err : new CameraError(err && err.name === 'NotAllowedError' ? 'camera-denied' : 'camera-failed');
    }
    this.video.srcObject = stream;
    await this.video.play().catch(() => {});
    onStatus('Loading body tracking…');
    const { PoseLandmarker, FilesetResolver } = await withTimeout(import(`${MP_BASE}/vision_bundle.mjs`), 30000, 'tracking-timeout');
    const files = await FilesetResolver.forVisionTasks(`${MP_BASE}/wasm`);
    const make = (delegate) => PoseLandmarker.createFromOptions(files, {
      baseOptions: { modelAssetPath: POSE_MODEL, delegate },
      runningMode: 'VIDEO', numPoses: 1,
      minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5,
    });
    try { this.pose = await withTimeout(make('GPU'), 30000, 'tracking-timeout'); }
    catch { this.pose = await withTimeout(make('CPU'), 30000, 'tracking-timeout'); }
    this.ready = true;
  }

  calibrate() { this.detector.calibrateCenter(readBody(this.landmarks)); }
  resetRound() { this.detector.reset(); }

  poll(nowMs) {
    if (this.ready && this.video.readyState >= 2 && this.video.currentTime !== this.lastVideoTime) {
      this.lastVideoTime = this.video.currentTime;
      const res = this.pose.detectForVideo(this.video, nowMs);
      this.landmarks = res.landmarks && res.landmarks[0] ? res.landmarks[0] : null;
      this.detector.update(readBody(this.landmarks), nowMs);
    }
    const d = this.detector;
    return {
      present: d.present, lean: d.lean, flaps: d.takeFlaps(),
      wingsUpMs: d.wingsUpHeldMs(nowMs), landmarks: this.landmarks,
    };
  }
}

// Keyboard (booth laptop / judges) and touch (phone) fallback.
// Space or tap = flap, arrows / A-D or drag sideways = steer. Holding Space for 1 s = "wings up" start.
export class KeyTouchInput {
  constructor(target) {
    this.lean = 0; this.keyLean = 0; this.touchLean = null;
    this.flaps = []; this.holdStart = null; this.lastInput = performance.now();
    const keys = new Set();
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      this.lastInput = performance.now();
      if (e.code === 'Space') { this.flaps.push({ power: 1 }); this.holdStart = performance.now(); e.preventDefault(); }
      keys.add(e.code); this.keyLean = (keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0) - (keys.has('ArrowLeft') || keys.has('KeyA') ? 1 : 0);
    });
    window.addEventListener('keyup', (e) => {
      if (e.code === 'Space') this.holdStart = null;
      keys.delete(e.code); this.keyLean = (keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0) - (keys.has('ArrowLeft') || keys.has('KeyA') ? 1 : 0);
    });
    let startX = null;
    // Listen on the whole window: on a phone the menu panels cover most of the canvas.
    const surface = target || window;
    surface.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (e.target && e.target.closest && e.target.closest('button, a')) return;
      this.lastInput = performance.now();
      this.flaps.push({ power: 1 }); this.holdStart = performance.now();
      startX = e.clientX;
    });
    surface.addEventListener('pointermove', (e) => {
      if (startX === null) return;
      this.touchLean = Math.max(-1, Math.min(1, (e.clientX - startX) / (window.innerWidth * 0.25)));
    });
    const end = () => { startX = null; this.touchLean = null; this.holdStart = null; };
    surface.addEventListener('pointerup', end);
    surface.addEventListener('pointercancel', end);
  }
  calibrate() {}
  resetRound() { this.flaps = []; }
  poll(nowMs) {
    const target = this.touchLean ?? this.keyLean;
    this.lean += (target - this.lean) * 0.25;
    const flaps = this.flaps; this.flaps = [];
    return {
      present: nowMs - this.lastInput < 30000, lean: this.lean, flaps,
      wingsUpMs: this.holdStart === null ? 0 : nowMs - this.holdStart, landmarks: null,
    };
  }
}

// Camera mode keeps touch and keyboard working too, so a phone player (or a judge) can always play.
export class HybridInput {
  constructor(camera, touch) { this.camera = camera; this.touch = touch; }
  calibrate() { this.camera.calibrate(); }
  resetRound() { this.camera.resetRound(); this.touch.resetRound(); }
  poll(nowMs) {
    const c = this.camera.poll(nowMs), t = this.touch.poll(nowMs);
    const touchActive = t.flaps.length > 0 || t.wingsUpMs > 0 || Math.abs(t.lean) > 0.05;
    return {
      present: c.present || t.present,
      lean: Math.max(-1, Math.min(1, (c.present ? c.lean : 0) + t.lean)),
      flaps: [...c.flaps, ...t.flaps],
      wingsUpMs: Math.max(c.wingsUpMs, t.wingsUpMs),
      landmarks: c.landmarks,
      bodyPresent: c.present, touchActive,
    };
  }
}
