// Every sound is synthesised in the browser, so there is no music licensing to worry about.
export class Sfx {
  constructor() { this.ctx = null; this.muted = false; }
  unlock() {
    if (!this.ctx) this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }
  tone(freq, start, dur, type = 'sine', gain = 0.15) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + start;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.ctx.destination);
    o.start(t); o.stop(t + dur + 0.05);
  }
  noise(start, dur, gain = 0.12, freq = 900) {
    if (!this.ctx || this.muted) return;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource(); src.buffer = buf;
    const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq;
    const g = this.ctx.createGain(); g.gain.value = gain;
    src.connect(f).connect(g).connect(this.ctx.destination);
    src.start(this.ctx.currentTime + start);
  }
  flap(power = 1) { this.noise(0, 0.18, 0.08 * power, 600 + 300 * power); }
  ring(combo = 1) { [0, 4, 7].forEach((s, i) => this.tone(523 * Math.pow(2, (s + combo * 2) / 12), i * 0.05, 0.25, 'triangle', 0.12)); }
  star() { this.tone(1318, 0, 0.12, 'sine', 0.08); this.tone(1760, 0.06, 0.15, 'sine', 0.06); }
  storm() { this.noise(0, 0.5, 0.25, 140); this.tone(90, 0, 0.4, 'sawtooth', 0.08); }
  layer() { [0, 4, 7, 12].forEach((s, i) => this.tone(392 * Math.pow(2, s / 12), i * 0.09, 0.3, 'square', 0.06)); }
  cloudNine() { [0, 4, 7, 12, 16, 19, 24].forEach((s, i) => this.tone(392 * Math.pow(2, s / 12), i * 0.1, 0.5, 'triangle', 0.1)); }
  beep(high = false) { this.tone(high ? 880 : 440, 0, 0.18, 'square', 0.08); }
  end() { [12, 7, 4, 0].forEach((s, i) => this.tone(330 * Math.pow(2, s / 12), i * 0.12, 0.3, 'triangle', 0.1)); }
}
