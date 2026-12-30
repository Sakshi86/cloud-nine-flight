// Draft Duel roster: 16 original fighters (names, looks and kits are our own, made for this booth).
// Each role has a job, and each kit has a clear strength and a clear weakness, so counters come
// out of the battle rules themselves rather than from a hand-written table.

export const ROLES = {
  vanguard: { label: 'Vanguard', color: '#5aa9ff', blurb: 'Frontline that soaks damage' },
  striker:  { label: 'Striker',  color: '#ff7a59', blurb: 'Melee damage dealer' },
  ranger:   { label: 'Ranger',   color: '#ffd166', blurb: 'Hits from range' },
  mystic:   { label: 'Mystic',   color: '#7ee0b5', blurb: 'Heals, shields or disrupts' },
  shade:    { label: 'Shade',    color: '#c792ff', blurb: 'Dives the backline' },
};

const BASE = {
  vanguard: { hp: 1150, atk: 54, cd: 1.2, range: 1.1, speed: 1.4, armor: 0.30 },
  striker:  { hp: 820,  atk: 74, cd: 1.0, range: 1.1, speed: 1.8, armor: 0.10 },
  ranger:   { hp: 600,  atk: 68, cd: 1.1, range: 4.0, speed: 1.5, armor: 0.00 },
  mystic:   { hp: 640,  atk: 34, cd: 1.2, range: 3.5, speed: 1.4, armor: 0.00 },
  shade:    { hp: 570,  atk: 84, cd: 0.9, range: 1.1, speed: 2.4, armor: 0.05 },
};

function hero(id, name, role, kit, tweak = {}) {
  return Object.freeze({ id, name, role, kit, ...BASE[role], ...tweak });
}

// kit: list of ability keys handled in battle.js; `text` is what the codex card shows.
export const HEROES = [
  hero('ironbloom', 'Ironbloom', 'vanguard', { taunt: true }, { armor: 0.33, hp: 1060, text: 'Heavy armour. Every 6s forces nearby enemies to hit it for 2s.' }),
  hero('keelward', 'Keelward', 'vanguard', { peel: true }, { armor: 0.26, atk: 46, hp: 1080, text: 'Stuns any Shade that attacks an ally near it.' }),
  hero('mossback', 'Mossback', 'vanguard', { regen: 0.014 }, { hp: 1260, armor: 0.18, text: 'Huge health that slowly regrows.' }),
  hero('halvard', 'Halvard', 'vanguard', { reflect: 0.3, reveal: true }, { hp: 1200, text: 'Reflects melee hits and sees through stealth.' }),

  hero('voltlance', 'Voltlance', 'striker', { pierce: true }, { atk: 76, text: 'Attacks ignore armour.' }),
  hero('ashfang', 'Ashfang', 'striker', { cleave: 0.55 }, { text: 'Each hit splashes nearby enemies.' }),
  hero('grindle', 'Grindle', 'striker', { berserk: 0.9, lifesteal: 0.12 }, { atk: 62, hp: 860, text: 'Hits harder as it gets hurt and heals from damage.' }),

  hero('quillfire', 'Quillfire', 'ranger', { burn: true }, { atk: 70, text: 'Arrows burn, cutting the target\'s healing in half.' }),
  hero('longwatch', 'Longwatch', 'ranger', { reveal: true, hunter: 0.35 }, { range: 5.5, atk: 104, cd: 1.5, text: 'Very long range, sees stealth, extra damage to Shades.' }),
  hero('skipjack', 'Skipjack', 'ranger', { kite: true }, { atk: 54, cd: 0.7, speed: 1.9, text: 'Fast shots and steps back from melee.' }),

  hero('tidewell', 'Tidewell', 'mystic', { heal: 140 }, { hp: 700, text: 'Heals the most hurt ally every 3s.' }),
  hero('aegisong', 'Aegisong', 'mystic', { shield: 210 }, { hp: 680, text: 'Shields the most hurt ally every 4.5s.' }),
  hero('hushveil', 'Hushveil', 'mystic', { silence: true }, { atk: 76, hp: 760, range: 3.8, text: 'Silences the strongest enemy every 6s, stopping its abilities.' }),

  hero('nightpin', 'Nightpin', 'shade', { dive: true, execute: 0.35 }, { hp: 720, atk: 92, text: 'Leaps onto the backline and finishes low targets.' }),
  hero('glasswing', 'Glasswing', 'shade', { dive: true, opener: 170 }, { hp: 620, atk: 98, text: 'Leaps in with a big first hit, but breaks easily.' }),
  hero('duskmoth', 'Duskmoth', 'shade', { stealth: 3, execute: 0.3 }, { text: 'Starts invisible for 3s and strikes hard from stealth.' }),
];

// Simple stand-ins used only to measure heroes fairly (never shown in the draft).
export const FILLERS = {
  recruit: Object.freeze({ id: 'recruit', name: 'Recruit', role: 'striker', kit: {}, hp: 860, atk: 54, cd: 1.0, range: 1.1, speed: 1.6, armor: 0.15 }),
  archer: Object.freeze({ id: 'archer', name: 'Archer', role: 'ranger', kit: {}, hp: 600, atk: 54, cd: 1.1, range: 4.0, speed: 1.5, armor: 0 }),
};

export const BY_ID = Object.fromEntries([...HEROES, ...Object.values(FILLERS)].map(h => [h.id, h]));
export const HERO_IDS = HEROES.map(h => h.id);
