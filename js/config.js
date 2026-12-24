// All tuning numbers live here so the booth crew (or Junie) can retune without touching game code.
export const CONFIG = {
  roundSeconds: 60,
  worldWidth: 1000,          // logical units across the screen
  layerHeight: 1300,         // metres between cloud layers
  layers: 9,                 // reach layer 9 = "Cloud Nine"
  gravity: 150,              // m/s^2 pulling the bird down
  drag: 0.9,                 // per-second vertical drag
  flapImpulse: 180,          // m/s added by a full-strength flap
  beginnerLiftBelow: 400,    // gentler gravity near the ground so every visitor takes off
  beginnerGravityScale: 0.35,
  maxClimb: 520,
  maxFall: -320,
  steerSpeed: 900,           // how fast the bird follows your lean
  ringEvery: 260,            // metres between rings
  ringRadius: 80,            // half-width of a ring's opening
  ringUpdraft: 90,           // m/s boost for flying through a ring
  ringPoints: 100,
  maxCombo: 5,
  starEvery: 140,
  starRadius: 55,
  starPoints: 25,
  stormEvery: 700,           // first storms appear after layer 2
  stormStartAltitude: 2200,
  stormRadius: 90,
  stormStunSeconds: 1.2,
  stormPenalty: 50,
  altitudePointsPer: 10,     // 1 point per 10 metres climbed
  idleResetSeconds: 20,      // result screen returns to attract mode
  lostPlayerSeconds: 5,      // ends a round if the player walks away
};
