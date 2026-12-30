// Pure game simulation: no DOM, no canvas. Deterministic for a given seed and input stream.
import { CONFIG } from './config.js';
import { makeRng } from './rng.js';

export function createRound(seed = Date.now() % 100000, cfg = CONFIG) {
  const rng = makeRng(seed);
  const round = {
    cfg, rng, seed,
    time: 0,
    over: false,
    player: { x: cfg.worldWidth / 2, alt: 0, vy: 0, stun: 0 },
    bestAlt: 0,
    score: 0,
    rings: [], stars: [], storms: [],
    ringsHit: 0, ringsMissed: 0, starsHit: 0, stormsHit: 0, flaps: 0,
    combo: 0, bestCombo: 0,
    layer: 0,
    events: [],          // render/audio layer drains these each frame
    nextRingAlt: 180, nextStarAlt: 120, nextStormAlt: cfg.stormStartAltitude,
  };
  spawnAhead(round);
  return round;
}

function spawnAhead(r) {
  const { cfg, rng } = r;
  const horizon = r.player.alt + 1600;
  const margin = 110;
  const randX = () => margin + rng() * (cfg.worldWidth - 2 * margin);
  while (r.nextRingAlt < horizon) {
    r.rings.push({ x: randX(), alt: r.nextRingAlt, state: 'open' });
    r.nextRingAlt += cfg.ringEvery * (0.85 + rng() * 0.3);
  }
  while (r.nextStarAlt < horizon) {
    r.stars.push({ x: randX(), alt: r.nextStarAlt, taken: false });
    r.nextStarAlt += cfg.starEvery * (0.7 + rng() * 0.6);
  }
  while (r.nextStormAlt < horizon) {
    const dir = rng() < 0.5 ? -1 : 1;
    r.storms.push({ x: randX(), alt: r.nextStormAlt, vx: dir * (60 + rng() * 90), hit: false });
    // storms get denser higher up
    const density = Math.max(0.45, 1 - r.nextStormAlt / 20000);
    r.nextStormAlt += cfg.stormEvery * density * (0.8 + rng() * 0.4);
  }
}

// input: { lean: -1..1, flaps: [{power: 0..1.5}] }
export function step(r, dt, input) {
  if (r.over) return r;
  const { cfg } = r;
  const p = r.player;
  r.time = Math.min(cfg.roundSeconds, r.time + dt);

  // steering: follow lean towards a target x
  const lean = Math.max(-1, Math.min(1, input.lean || 0));
  const targetX = cfg.worldWidth / 2 + lean * (cfg.worldWidth / 2 - 60);
  const dx = targetX - p.x;
  const maxMove = cfg.steerSpeed * dt;
  p.x += Math.max(-maxMove, Math.min(maxMove, dx * Math.min(1, dt * 6)));

  // flapping (ignored while stunned by a storm)
  if (p.stun > 0) {
    p.stun = Math.max(0, p.stun - dt);
  } else {
    for (const f of input.flaps || []) {
      const power = Math.max(0.3, Math.min(1.5, f.power ?? 1));
      p.vy += cfg.flapImpulse * power;
      r.flaps += 1;
      r.events.push({ type: 'flap', power });
    }
  }

  // vertical physics
  const prevAlt = p.alt;
  const g = p.alt < cfg.beginnerLiftBelow ? cfg.gravity * cfg.beginnerGravityScale : cfg.gravity;
  p.vy += (-g - cfg.drag * p.vy) * dt;
  p.vy = Math.max(cfg.maxFall, Math.min(cfg.maxClimb, p.vy));
  p.alt += p.vy * dt;
  if (p.alt < 0) { p.alt = 0; p.vy = Math.max(0, p.vy); }

  // rings: checked when the bird crosses the ring's altitude going up
  for (const ring of r.rings) {
    if (ring.state !== 'open') continue;
    if (prevAlt < ring.alt && p.alt >= ring.alt) {
      if (Math.abs(p.x - ring.x) <= cfg.ringRadius) {
        ring.state = 'hit';
        r.combo = Math.min(cfg.maxCombo, r.combo + 1);
        r.bestCombo = Math.max(r.bestCombo, r.combo);
        r.ringsHit += 1;
        r.score += cfg.ringPoints * r.combo;
        p.vy = Math.min(cfg.maxClimb, p.vy + cfg.ringUpdraft);
        r.events.push({ type: 'ring', combo: r.combo, x: ring.x, alt: ring.alt });
      } else {
        ring.state = 'missed';
        r.ringsMissed += 1;
        if (r.combo > 0) r.events.push({ type: 'comboLost' });
        r.combo = 0;
      }
    }
  }

  // stars
  for (const s of r.stars) {
    if (s.taken) continue;
    if (Math.hypot(p.x - s.x, (p.alt - s.alt) * 0.6) < cfg.starRadius) {
      s.taken = true;
      r.starsHit += 1;
      r.score += cfg.starPoints;
      r.events.push({ type: 'star', x: s.x, alt: s.alt });
    }
  }

  // storms drift sideways and bounce at the edges
  for (const st of r.storms) {
    st.x += st.vx * dt;
    if (st.x < 60 || st.x > cfg.worldWidth - 60) st.vx *= -1;
    if (st.hit) continue;
    if (Math.hypot(p.x - st.x, (p.alt - st.alt) * 0.6) < cfg.stormRadius) {
      st.hit = true;
      r.stormsHit += 1;
      p.stun = cfg.stormStunSeconds;
      p.vy = Math.min(p.vy, -120);
      r.score = Math.max(0, r.score - cfg.stormPenalty);
      r.combo = 0;
      r.events.push({ type: 'storm', x: st.x, alt: st.alt });
    }
  }

  // altitude points and cloud layers
  if (p.alt > r.bestAlt) {
    const gained = Math.floor(p.alt / cfg.altitudePointsPer) - Math.floor(r.bestAlt / cfg.altitudePointsPer);
    r.score += Math.max(0, gained);
    r.bestAlt = p.alt;
  }
  const layer = Math.min(cfg.layers, Math.floor(r.bestAlt / cfg.layerHeight));
  if (layer > r.layer) {
    r.layer = layer;
    r.events.push({ type: layer === cfg.layers ? 'cloudNine' : 'layer', layer });
  }

  // forget things far below; spawn new things above
  const floor = p.alt - 900;
  r.rings = r.rings.filter(o => o.alt > floor);
  r.stars = r.stars.filter(o => o.alt > floor);
  r.storms = r.storms.filter(o => o.alt > floor);
  spawnAhead(r);

  if (r.time >= cfg.roundSeconds) {
    r.over = true;
    r.events.push({ type: 'end' });
  }
  return r;
}

export function summary(r) {
  return {
    score: r.score,
    altitude: Math.round(r.bestAlt),
    layer: r.layer,
    reachedCloudNine: r.layer >= r.cfg.layers,
    ringsHit: r.ringsHit,
    ringsMissed: r.ringsMissed,
    stars: r.starsHit,
    storms: r.stormsHit,
    bestCombo: r.bestCombo,
    flaps: r.flaps,
  };
}

// Simple autopilot used by the attract-mode demo flight and by tests.
export function autopilot(r, flapsPerSecond = 2) {
  const p = r.player;
  const next = r.rings.find(o => o.state === 'open' && o.alt > p.alt);
  const storm = r.storms.find(s => !s.hit && s.alt > p.alt && s.alt - p.alt < 250 && Math.abs(s.x - p.x) < 160);
  let targetX = next ? next.x : r.cfg.worldWidth / 2;
  if (storm) targetX = storm.x > p.x ? Math.max(80, storm.x - 260) : Math.min(r.cfg.worldWidth - 80, storm.x + 260);
  const lean = (targetX - r.cfg.worldWidth / 2) / (r.cfg.worldWidth / 2 - 60);
  return { lean, flapsPerSecond };
}
