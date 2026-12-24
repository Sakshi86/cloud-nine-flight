// Input sources. Each one exposes the same shape every frame:
//   { present, lean, flaps: [{power}], wingsUpMs, landmarks }
import { readBody, FlapDetector } from './gesture.js';

// MediaPipe is bundled in /vendor and the model in /models, so the booth works without a CDN.
const MP_BASE = new URL('../vendor/mediapipe', import.meta.url).href;
const POSE_MODEL = new URL('../models/pose_landmarker_lite.task', import.meta.url).href;

// Hands-free camera control. Video frames are processed on this device only and never uploaded.
export class CameraInput {
  constructor(videoEl) {
    this.video = videoEl;
    this.detector = new FlapDetector();
    this.landmarks = null;
    this.lastVideoTime = -1;
    this.ready = false;
  }

  async start() {
    const { PoseLandmarker, FilesetResolver } = await import(`${MP_BASE}/vision_bundle.mjs`);
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false,
    });
    this.video.srcObject = stream;
    await this.video.play();
    const files = await FilesetResolver.forVisionTasks(`${MP_BASE}/wasm`);
    const make = (delegate) => PoseLandmarker.createFromOptions(files, {
      baseOptions: { modelAssetPath: POSE_MODEL, delegate },
      runningMode: 'VIDEO', numPoses: 1,
      minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5,
    });
    try { this.pose = await make('GPU'); } catch { this.pose = await make('CPU'); }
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
    target.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      this.lastInput = performance.now();
      this.flaps.push({ power: 1 }); this.holdStart = performance.now();
      startX = e.clientX;
    });
    target.addEventListener('pointermove', (e) => {
      if (startX === null) return;
      this.touchLean = Math.max(-1, Math.min(1, (e.clientX - startX) / (window.innerWidth * 0.25)));
    });
    const end = () => { startX = null; this.touchLean = null; this.holdStart = null; };
    target.addEventListener('pointerup', end);
    target.addEventListener('pointercancel', end);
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
