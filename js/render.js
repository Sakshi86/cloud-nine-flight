// Canvas renderer: sky, cloud layers, rings, stars, storms, the bird, particles and the HUD.
// Everything is drawn with shapes, so there are no third-party art assets.
const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = (t) => Math.max(0, Math.min(1, t));
function mix(c1, c2, t) {
  return `rgb(${Math.round(lerp(c1[0], c2[0], t))},${Math.round(lerp(c1[1], c2[1], t))},${Math.round(lerp(c1[2], c2[2], t))})`;
}
// sky colours from the ground (sunrise) to the edge of space
const SKY = [
  { f: 0.0, top: [110, 180, 255], bottom: [255, 205, 160] },
  { f: 0.35, top: [40, 120, 230], bottom: [130, 200, 255] },
  { f: 0.7, top: [20, 40, 120], bottom: [50, 110, 210] },
  { f: 1.0, top: [4, 6, 24], bottom: [20, 30, 90] },
];

export class Renderer {
  constructor(canvas) {
    this.c = canvas; this.g = canvas.getContext('2d');
    this.particles = []; this.texts = []; this.camAlt = 0; this.flapAnim = 0; this.shake = 0;
    this.bgClouds = Array.from({ length: 18 }, (_, i) => ({ x: Math.random(), y: Math.random(), s: 0.6 + Math.random() * 1.4, d: 0.2 + (i % 3) * 0.25 }));
    this.spaceStars = Array.from({ length: 120 }, () => ({ x: Math.random(), y: Math.random(), r: Math.random() * 1.6 + 0.3 }));
    this.resize(); window.addEventListener('resize', () => this.resize());
  }
  resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.c.width = Math.floor(innerWidth * dpr); this.c.height = Math.floor(innerHeight * dpr);
    this.c.style.width = innerWidth + 'px'; this.c.style.height = innerHeight + 'px';
    this.g.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.W = innerWidth; this.H = innerHeight;
    this.PW = Math.min(this.W, this.H * 1.25); this.ox = (this.W - this.PW) / 2; this.s = this.PW / 1000;
  }
  sx(x) { return this.ox + x * this.s; }
  sy(alt) { return this.H * 0.64 - (alt - this.camAlt) * this.s * 0.85; }

  // turn simulation events into particles and floating text
  consume(round, sfx) {
    for (const e of round.events) {
      if (e.type === 'flap') { this.flapAnim = 1; sfx?.flap(e.power); this.burst(round.player.x, round.player.alt - 20, 6, '255,255,255', 120); }
      if (e.type === 'ring') { sfx?.ring(e.combo); this.burst(e.x, e.alt, 26, '255,215,90', 320); this.float(e.x, e.alt, `+${round.cfg.ringPoints * e.combo}${e.combo > 1 ? `  x${e.combo}` : ''}`, '#ffd75a'); }
      if (e.type === 'star') { sfx?.star(); this.burst(e.x, e.alt, 12, '160,240,255', 200); this.float(e.x, e.alt, `+${round.cfg.starPoints}`, '#a0f0ff'); }
      if (e.type === 'storm') { sfx?.storm(); this.shake = 0.5; this.burst(e.x, e.alt, 30, '120,120,160', 260); this.float(round.player.x, round.player.alt, 'STORM!', '#ff7a7a'); }
      if (e.type === 'comboLost') this.float(round.player.x, round.player.alt + 60, 'combo lost', '#ffffff99');
      if (e.type === 'layer') { sfx?.layer(); this.banner = { text: `CLOUD LAYER ${e.layer}`, t: 1.6 }; }
      if (e.type === 'cloudNine') { sfx?.cloudNine(); this.banner = { text: 'CLOUD NINE!', t: 3 }; this.burst(round.player.x, round.player.alt, 80, '255,255,255', 500); }
    }
    round.events.length = 0;
  }
  burst(x, alt, n, rgb, speed) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = speed * (0.3 + Math.random() * 0.7);
      this.particles.push({ x, alt, vx: Math.cos(a) * v, va: Math.sin(a) * v, life: 0.6 + Math.random() * 0.5, rgb });
    }
  }
  float(x, alt, text, color) { this.texts.push({ x, alt, text, color, life: 1.2 }); }

  draw(round, dt, opts = {}) {
    const { g, W, H } = this;
    const cfg = round.cfg, p = round.player;
    const top = cfg.layers * cfg.layerHeight;
    this.camAlt = lerp(this.camAlt, p.alt, clamp01(dt * 4));
    this.flapAnim = Math.max(0, this.flapAnim - dt * 3);
    this.shake = Math.max(0, this.shake - dt);
    g.save();
    if (this.shake > 0) g.translate((Math.random() - 0.5) * 16 * this.shake, (Math.random() - 0.5) * 16 * this.shake);

    // sky gradient by altitude
    const f = clamp01(this.camAlt / top);
    let i = 0; while (i < SKY.length - 2 && f > SKY[i + 1].f) i++;
    const t = clamp01((f - SKY[i].f) / (SKY[i + 1].f - SKY[i].f));
    const grad = g.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, mix(SKY[i].top, SKY[i + 1].top, t));
    grad.addColorStop(1, mix(SKY[i].bottom, SKY[i + 1].bottom, t));
    g.fillStyle = grad; g.fillRect(-20, -20, W + 40, H + 40);

    // stars fade in near space
    const starAlpha = clamp01((f - 0.55) / 0.35);
    if (starAlpha > 0) {
      g.fillStyle = `rgba(255,255,255,${starAlpha})`;
      for (const s of this.spaceStars) { g.beginPath(); g.arc(s.x * W, ((s.y * H + this.camAlt * 0.02) % H), s.r, 0, 7); g.fill(); }
    }
    // parallax background clouds (thin out with height)
    const cloudAlpha = 0.5 * (1 - starAlpha);
    for (const c of this.bgClouds) {
      const y = ((c.y * H * 1.4 + this.camAlt * c.d * this.s) % (H * 1.4)) - H * 0.2;
      this.puff(c.x * W, y, 60 * c.s, `rgba(255,255,255,${cloudAlpha * c.d})`);
    }

    // cloud layers
    for (let L = 1; L <= cfg.layers; L++) {
      const y = this.sy(L * cfg.layerHeight);
      if (y < -120 || y > H + 120) continue;
      g.fillStyle = 'rgba(255,255,255,0.22)'; g.fillRect(0, y - 18, W, 36);
      for (let k = 0; k < 9; k++) this.puff((k / 8) * W, y, 46, 'rgba(255,255,255,0.35)');
      g.fillStyle = 'rgba(255,255,255,0.9)'; g.font = `700 ${Math.round(14 + this.s * 10)}px system-ui, sans-serif`; g.textAlign = 'left';
      g.fillText(L === cfg.layers ? 'CLOUD NINE' : `LAYER ${L}`, 16, y - 26);
    }
    // ground
    const gy = this.sy(0);
    if (gy < H + 40) { g.fillStyle = '#2f7d4f'; g.fillRect(0, gy + 30, W, H); g.fillStyle = '#3fa565'; g.fillRect(0, gy + 30, W, 8); }

    // rings, stars, storms
    for (const r of round.rings) this.ring(r, round.time);
    for (const s of round.stars) if (!s.taken) this.star(this.sx(s.x), this.sy(s.alt), 14 * Math.max(1, this.s * 1.4), round.time);
    for (const st of round.storms) this.storm(st, round.time);

    // particles
    for (const q of this.particles) { q.life -= dt; q.x += q.vx * dt; q.alt += q.va * dt; q.va -= 300 * dt; }
    this.particles = this.particles.filter(q => q.life > 0);
    for (const q of this.particles) { g.fillStyle = `rgba(${q.rgb},${clamp01(q.life)})`; g.fillRect(this.sx(q.x) - 2, this.sy(q.alt) - 2, 4, 4); }

    this.bird(this.sx(p.x), this.sy(p.alt), p, opts.lean || 0);

    for (const tx of this.texts) { tx.life -= dt; tx.alt += 80 * dt; }
    this.texts = this.texts.filter(tx => tx.life > 0);
    g.textAlign = 'center';
    for (const tx of this.texts) {
      g.globalAlpha = clamp01(tx.life); g.fillStyle = tx.color; g.font = `800 ${Math.round(18 + 10 * this.s)}px system-ui, sans-serif`;
      g.fillText(tx.text, this.sx(tx.x), this.sy(tx.alt) - 40); g.globalAlpha = 1;
    }
    g.restore();
    if (opts.hud) this.hud(round);
    if (this.banner) {
      this.banner.t -= dt;
      if (this.banner.t > 0) {
        g.globalAlpha = clamp01(this.banner.t); g.fillStyle = '#fff'; g.textAlign = 'center';
        g.font = `900 ${Math.round(Math.min(W, H) * 0.09)}px system-ui, sans-serif`;
        g.shadowColor = 'rgba(0,90,200,0.9)'; g.shadowBlur = 24;
        g.fillText(this.banner.text, W / 2, H * 0.32); g.shadowBlur = 0; g.globalAlpha = 1;
      } else this.banner = null;
    }
  }

  puff(x, y, r, color) {
    const g = this.g; g.fillStyle = color; g.beginPath();
    g.arc(x, y, r, 0, 7); g.arc(x + r * 0.9, y + r * 0.2, r * 0.75, 0, 7); g.arc(x - r * 0.9, y + r * 0.25, r * 0.7, 0, 7); g.fill();
  }
  ring(r, time) {
    const g = this.g, x = this.sx(r.x), y = this.sy(r.alt);
    if (y < -100 || y > this.H + 100) return;
    const w = r.radius ?? 80, rx = w * this.s, ry = 18 * Math.max(1, this.s);
    g.lineWidth = 8 * Math.max(0.8, this.s);
    if (r.state === 'open') {
      g.strokeStyle = `hsl(${45 + Math.sin(time * 6) * 10}, 100%, 60%)`;
      g.shadowColor = '#ffd75a'; g.shadowBlur = 16;
    } else if (r.state === 'hit') { g.strokeStyle = 'rgba(120,255,180,0.5)'; g.shadowBlur = 0; }
    else { g.strokeStyle = 'rgba(255,255,255,0.18)'; g.shadowBlur = 0; }
    g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); g.stroke(); g.shadowBlur = 0;
  }
  star(x, y, r, time) {
    if (y < -50 || y > this.H + 50) return;
    const g = this.g; g.save(); g.translate(x, y); g.rotate(time * 1.5);
    g.fillStyle = '#bff6ff'; g.shadowColor = '#7fe8ff'; g.shadowBlur = 12; g.beginPath();
    for (let k = 0; k < 10; k++) { const a = (k * Math.PI) / 5 - Math.PI / 2, rr = k % 2 ? r * 0.45 : r; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
    g.closePath(); g.fill(); g.restore();
  }
  storm(st, time) {
    const x = this.sx(st.x), y = this.sy(st.alt);
    if (y < -150 || y > this.H + 150) return;
    const r = 52 * Math.max(0.8, this.s);
    this.puff(x, y, r, st.hit ? 'rgba(70,70,90,0.45)' : 'rgba(55,55,80,0.92)');
    if (!st.hit && Math.sin(time * 9 + st.x) > 0.6) {
      const g = this.g; g.strokeStyle = '#fff36a'; g.lineWidth = 3; g.beginPath();
      g.moveTo(x - 8, y + r * 0.5); g.lineTo(x + 6, y + r * 0.9); g.lineTo(x - 4, y + r * 1.0); g.lineTo(x + 10, y + r * 1.5); g.stroke();
    }
  }
  bird(x, y, p, lean) {
    const g = this.g, size = 46 * Math.max(0.9, this.s * 1.3);
    const wing = p.stun > 0 ? Math.sin(performance.now() / 40) * 0.6 : 0.35 + this.flapAnim * -1.1 + Math.sin(performance.now() / 300) * 0.08;
    g.save(); g.translate(x, y); g.rotate(lean * 0.35);
    // glow trail
    g.fillStyle = 'rgba(120,200,255,0.25)'; g.beginPath(); g.ellipse(0, size * 0.9, size * 0.35, size * 0.9, 0, 0, 7); g.fill();
    for (const side of [-1, 1]) {
      g.save(); g.scale(side, 1); g.rotate(wing);
      g.fillStyle = p.stun > 0 ? '#c9c9d6' : '#ffffff'; g.strokeStyle = '#0a6cff'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(0, 0); g.lineTo(size * 1.6, -size * 0.25); g.lineTo(size * 1.15, size * 0.35); g.closePath(); g.fill(); g.stroke();
      g.restore();
    }
    g.fillStyle = '#0a6cff'; g.beginPath(); g.moveTo(0, -size * 0.75); g.lineTo(size * 0.28, size * 0.5); g.lineTo(0, size * 0.3); g.lineTo(-size * 0.28, size * 0.5); g.closePath(); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(0, -size * 0.3, size * 0.09, 0, 7); g.fill();
    g.restore();
  }
  hud(round) {
    const g = this.g, W = this.W, cfg = round.cfg;
    const left = Math.max(0, Math.ceil(cfg.roundSeconds - round.time));
    const big = Math.round(Math.min(W, this.H) * 0.075);
    g.fillStyle = 'rgba(0,20,60,0.35)'; g.fillRect(0, 0, W, big * 1.9);
    g.fillStyle = left <= 10 ? '#ffd75a' : '#fff'; g.textAlign = 'center'; g.font = `900 ${big}px system-ui, sans-serif`;
    g.fillText(String(left), W / 2, big * 1.05);
    // layer pips
    const pip = big * 0.18, gap = pip * 2.8, start = W / 2 - ((cfg.layers - 1) * gap) / 2;
    for (let k = 0; k < cfg.layers; k++) {
      g.fillStyle = k < round.layer ? '#ffd75a' : 'rgba(255,255,255,0.35)';
      g.beginPath(); g.arc(start + k * gap, big * 1.5, pip, 0, 7); g.fill();
    }
    g.font = `800 ${Math.round(big * 0.5)}px system-ui, sans-serif`; g.fillStyle = '#fff';
    g.textAlign = 'left'; g.fillText(`${Math.round(round.player.alt).toLocaleString()} m`, 16, big * 0.8);
    g.textAlign = 'right'; g.fillText(round.score.toLocaleString(), W - 16, big * 0.8);
    g.font = `600 ${Math.round(big * 0.28)}px system-ui, sans-serif`; g.fillStyle = 'rgba(255,255,255,0.8)';
    g.textAlign = 'left'; g.fillText('ALTITUDE', 16, big * 1.3);
    g.textAlign = 'right'; g.fillText(round.combo > 1 ? `SCORE  ·  COMBO x${round.combo}` : 'SCORE', W - 16, big * 1.3);
  }

  // small mirrored stick figure so players can see the camera is following them
  skeleton(landmarks, present, video) {
    const g = this.g, w = Math.min(180, this.W * 0.3), h = w * 0.75, x0 = this.W - w - 12, y0 = this.H - h - 12;
    g.save();
    g.beginPath(); g.rect(x0, y0, w, h); g.clip();
    g.fillStyle = 'rgba(0,20,60,0.55)'; g.fillRect(x0, y0, w, h);
    // Mirrored camera picture, so players can see whether their arms are in view.
    if (video && video.readyState >= 2 && video.videoWidth) {
      const vr = video.videoWidth / video.videoHeight, br = w / h;
      let sw = video.videoWidth, sh = video.videoHeight, sx = 0, sy = 0;
      if (vr > br) { sw = sh * br; sx = (video.videoWidth - sw) / 2; } else { sh = sw / br; sy = (video.videoHeight - sh) / 2; }
      g.save();
      g.globalAlpha = 0.75;
      g.translate(x0 + w, y0); g.scale(-1, 1);
      g.drawImage(video, sx, sy, sw, sh, 0, 0, w, h);
      g.restore();
    }
    if (landmarks) {
      const ok = (i) => landmarks[i] && (landmarks[i].visibility === undefined || landmarks[i].visibility > 0.5);
      const P = (i) => [x0 + (1 - landmarks[i].x) * w, y0 + landmarks[i].y * h];
      const bones = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24]];
      g.strokeStyle = '#ffffff'; g.lineWidth = 3;
      for (const [a, b] of bones) {
        if (!ok(a) || !ok(b)) continue;
        const [ax, ay] = P(a), [bx, by] = P(b); g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke();
      }
      if (ok(0)) { const [nx, ny] = P(0); g.beginPath(); g.arc(nx, ny, 6, 0, 7); g.stroke(); }
    }
    g.restore();
    g.strokeStyle = present ? '#7fffb0' : '#ff8a8a'; g.lineWidth = 2; g.strokeRect(x0, y0, w, h);
    if (!present) {
      g.fillStyle = '#fff'; g.font = '600 12px system-ui, sans-serif'; g.textAlign = 'center';
      g.fillText(landmarks ? 'show both arms' : 'step into view', x0 + w / 2, y0 + h - 10);
    }
  }
}
