// Deterministic auto-battle. The same teams and seed always give the same fight, so the
// on-screen replay, the AI's predictions and the tests all use this one engine.
import { BY_ID } from './heroes.js';
import { makeRng } from './rng.js';

export const DT = 0.1;          // seconds per tick
export const MAX_TIME = 40;     // a fight never runs longer than this
const ARENA_W = 12;
const LANES = [1.2, 2.5, 3.8];

function makeUnit(id, team, slot, uid, rng) {
  const h = BY_ID[id];
  if (!h) throw new Error(`Unknown hero ${id}`);
  const melee = h.range < 2;
  const x = team === 0 ? (melee ? 3 : 1.2) : (melee ? ARENA_W - 3 : ARENA_W - 1.2);
  const jitter = (rng() - 0.5) * 0.8;
  return {
    uid, id, team, name: h.name, role: h.role, kit: h.kit,
    maxHp: h.hp, hp: h.hp, atk: h.atk, cd: h.cd, range: h.range, speed: h.speed, armor: h.armor,
    x: x + jitter, y: LANES[slot % 3] + (rng() - 0.5) * 0.6, alive: true,
    atkTimer: 0.3 + slot * 0.1, abilityTimer: 1.5, peelTimer: 0,
    stun: 0, silence: 0, taunted: 0, tauntBy: null, shield: 0, burn: 0, burnDps: 0,
    stealth: h.kit.stealth || 0, opened: false, dived: false,
    dmgDone: 0, healDone: 0, dmgTaken: 0, kills: 0,
  };
}

function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }

export class Battle {
  constructor(teamA, teamB, seed = 1) {
    this.rng = makeRng(seed);
    this.t = 0;
    this.units = [];
    let uid = 0;
    teamA.forEach((id, i) => this.units.push(makeUnit(id, 0, i, uid++, this.rng)));
    teamB.forEach((id, i) => this.units.push(makeUnit(id, 1, i, uid++, this.rng)));
    this.events = [];
    this.timeline = [];   // [t, hp share of team A] sampled every 0.5s
    this.over = false;
    this.winner = null;
  }

  alive(team) { return this.units.filter(u => u.alive && u.team === team); }
  hpShare(team) {
    const us = this.units.filter(u => u.team === team);
    return us.reduce((s, u) => s + Math.max(0, u.hp), 0) / us.reduce((s, u) => s + u.maxHp, 0);
  }

  log(type, src, dst, amount = 0) {
    const e = { t: +this.t.toFixed(1), type, src: src?.uid ?? null, dst: dst?.uid ?? null, amount: Math.round(amount) };
    this.events.push(e);
    this.tickEvents.push(e);
  }

  canSee(attacker, target) { return target.stealth <= 0 || !!attacker.kit.reveal; }

  pickTarget(u) {
    const foes = this.alive(1 - u.team).filter(f => this.canSee(u, f));
    if (!foes.length) return null;
    if (u.taunted > 0 && u.tauntBy?.alive) return u.tauntBy;
    if (u.diveTarget?.alive && this.canSee(u, u.diveTarget)) return u.diveTarget;
    if (u.role === 'shade') {
      const back = foes.filter(f => f.range >= 2);
      const pool = back.length ? back : foes;
      return pool.reduce((a, b) => (b.hp < a.hp ? b : a));
    }
    return foes.reduce((a, b) => (dist(u, b) < dist(u, a) ? b : a));
  }

  damage(src, dst, raw, { canCleave = true, melee = true } = {}) {
    let amount = raw;
    if (src.kit.hunter && dst.role === 'shade') amount *= 1 + src.kit.hunter;
    if (src.kit.execute && dst.hp / dst.maxHp < src.kit.execute) amount *= 2;
    if (src.kit.stealth && src.stealth > 0) amount *= 1.8;
    if (!src.kit.pierce) amount *= 1 - dst.armor;
    if (dst.shield > 0) {
      const absorbed = Math.min(dst.shield, amount);
      dst.shield -= absorbed; amount -= absorbed;
    }
    dst.hp -= amount; dst.dmgTaken += amount; src.dmgDone += amount;
    if (src.kit.lifesteal) this.heal(src, src, amount * src.kit.lifesteal, false);
    if (melee && dst.kit.reflect && src.alive) {
      const back = amount * dst.kit.reflect;
      src.hp -= back; src.dmgTaken += back; dst.dmgDone += back;
      if (src.hp <= 0) this.kill(dst, src);
    }
    if (src.kit.burn) { dst.burn = 3; dst.burnDps = 14; dst.burnBy = src; }
    if (canCleave && src.kit.cleave) {
      for (const o of this.alive(dst.team)) {
        if (o !== dst && dist(o, dst) < 1.4) this.damage(src, o, raw * src.kit.cleave, { canCleave: false, melee });
      }
    }
    if (dst.hp <= 0 && dst.alive) this.kill(src, dst);
  }

  heal(src, dst, amount, logIt = true) {
    if (!dst.alive) return 0;
    const eff = Math.min(dst.burn > 0 ? amount / 2 : amount, dst.maxHp - dst.hp);
    dst.hp += eff; src.healDone += eff;
    if (logIt && eff > 0) this.log('heal', src, dst, eff);
    return eff;
  }

  kill(src, dst) {
    dst.alive = false; dst.hp = 0; src.kills += 1;
    this.log('kill', src, dst);
  }

  peelCheck(attacker, victim) {
    if (attacker.role !== 'shade') return false;
    for (const g of this.alive(victim.team)) {
      if (g.kit.peel && g.peelTimer <= 0 && g.silence <= 0 && dist(g, victim) < 2.6) {
        attacker.stun = 1.3; g.peelTimer = 3.5;
        this.log('peel', g, attacker);
        this.damage(g, attacker, 40, { canCleave: false, melee: false });
        return true;
      }
    }
    return false;
  }

  useAbility(u) {
    const allies = this.alive(u.team), foes = this.alive(1 - u.team);
    const k = u.kit;
    if (k.heal) {
      const t = allies.filter(a => a.hp < a.maxHp).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
      if (t) { this.heal(u, t, k.heal); u.abilityTimer = 3; }
    } else if (k.shield) {
      const t = allies.slice().sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
      if (t) { t.shield = Math.max(t.shield, k.shield); this.log('shield', u, t, k.shield); u.abilityTimer = 4.5; }
    } else if (k.silence) {
      const t = foes.slice().sort((a, b) => b.atk - a.atk || (b.kit.heal ? 1 : 0) - (a.kit.heal ? 1 : 0))[0];
      const healer = foes.find(f => f.kit.heal || f.kit.shield);
      const target = healer || t;
      if (target) { target.silence = 3; target.stealth = 0; target.shield = 0; this.log('silence', u, target); u.abilityTimer = 5; }
    } else if (k.taunt) {
      const near = foes.filter(f => dist(f, u) < 3.2);
      if (near.length) {
        near.forEach(f => { f.taunted = 2; f.tauntBy = u; });
        this.log('taunt', u, null, near.length); u.abilityTimer = 6;
      }
    }
  }

  step() {
    if (this.over) return [];
    this.tickEvents = [];
    const r = this.rng;
    for (const u of this.units) {
      if (!u.alive) continue;
      // timers
      u.stun = Math.max(0, u.stun - DT); u.silence = Math.max(0, u.silence - DT);
      u.taunted = Math.max(0, u.taunted - DT); u.peelTimer = Math.max(0, u.peelTimer - DT);
      if (u.stealth > 0) u.stealth = Math.max(0, u.stealth - DT);
      if (u.burn > 0) {
        u.burn = Math.max(0, u.burn - DT);
        const d = u.burnDps * DT; u.hp -= d; u.dmgTaken += d;
        if (u.burnBy) u.burnBy.dmgDone += d;
        if (u.hp <= 0) { this.kill(u.burnBy || u, u); continue; }
      }
      if (u.kit.regen && u.silence <= 0) this.heal(u, u, u.maxHp * u.kit.regen * DT, false);
      if (u.stun > 0) continue;

      // dive once, early in the fight
      if (u.kit.dive && !u.dived && this.t >= 0.5) {
        u.dived = true;
        // each diver takes a different backliner, so stacking Shades spreads them thin
        const back = this.alive(1 - u.team).filter(f => f.range >= 2);
        const free = back.filter(f => !f.divedBy);
        const tgt = (free.length ? free : back.length ? back : this.alive(1 - u.team))[0];
        if (tgt) { tgt.divedBy = u; u.diveTarget = tgt; u.x = tgt.x + (u.team === 0 ? 0.8 : -0.8); u.y = tgt.y; this.log('dive', u, tgt); }
      }

      // ability
      u.abilityTimer -= DT;
      if (u.abilityTimer <= 0 && u.silence <= 0) { this.useAbility(u); if (u.abilityTimer <= 0) u.abilityTimer = 0.5; }

      const tgt = this.pickTarget(u);
      if (!tgt) continue;
      const d = dist(u, tgt);
      // kiting: step away from melee that gets close
      if (u.kit.kite) {
        const threat = this.alive(1 - u.team).find(f => f.range < 2 && dist(f, u) < 1.6);
        if (threat) {
          const dir = u.team === 0 ? -1 : 1;
          u.x = Math.min(ARENA_W - 0.3, Math.max(0.3, u.x + dir * u.speed * DT * 0.8));
        }
      }
      if (d > u.range) {
        const step = Math.min(u.speed * DT, d - u.range + 0.01);
        u.x += ((tgt.x - u.x) / d) * step; u.y += ((tgt.y - u.y) / d) * step;
      } else {
        u.atkTimer -= DT;
        if (u.atkTimer <= 0) {
          u.atkTimer = u.cd * (0.95 + r() * 0.1);
          if (this.peelCheck(u, tgt)) continue;
          let raw = u.atk * (0.8 + r() * 0.4) * (r() < 0.12 ? 1.5 : 1);
          if (u.kit.berserk) raw *= 1 + (1 - u.hp / u.maxHp) * u.kit.berserk;
          if (u.kit.opener && !u.opened) { raw += u.kit.opener; u.opened = true; }
          const wasStealth = u.stealth > 0;
          this.damage(u, tgt, raw, { melee: u.range < 2 });
          if (wasStealth) u.stealth = 0;
          this.log('hit', u, tgt, raw);
        }
      }
    }
    this.t = +(this.t + DT).toFixed(2);
    if (Math.abs(this.t * 2 - Math.round(this.t * 2)) < 1e-6) this.timeline.push([this.t, this.hpShare(0), this.hpShare(1)]);
    const a = this.alive(0).length, b = this.alive(1).length;
    if (!a || !b || this.t >= MAX_TIME) {
      this.over = true;
      if (a && !b) this.winner = 0;
      else if (b && !a) this.winner = 1;
      else this.winner = this.hpShare(0) >= this.hpShare(1) ? 0 : 1;
      this.log('end', null, null, this.winner);
    }
    return this.tickEvents;
  }

  run() { while (!this.over) this.step(); return this; }
}

export function runBattle(teamA, teamB, seed = 1) {
  return new Battle(teamA, teamB, seed).run();
}

// Share of fights team A wins over `n` seeds.
export function winRate(teamA, teamB, n = 40, seed0 = 1) {
  let w = 0;
  for (let i = 0; i < n; i++) if (runBattle(teamA, teamB, seed0 + i * 7919).winner === 0) w++;
  return w / n;
}
