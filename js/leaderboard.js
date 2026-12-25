// Booth leaderboard. Stays on the booth device (localStorage); stores only a generated call sign and the score.
const KEY = 'cloud-nine-flight:board:v1';
const ADJ = ['Swift', 'Sky', 'Storm', 'Nimbus', 'Solar', 'Turbo', 'Nova', 'Zephyr', 'Comet', 'Aero', 'Halo', 'Rapid'];
const NOUN = ['Falcon', 'Kite', 'Swallow', 'Hawk', 'Glider', 'Wing', 'Jet', 'Lark', 'Owl', 'Raven', 'Condor', 'Swift'];

export function callSign(rng = Math.random) {
  const a = ADJ[Math.floor(rng() * ADJ.length)], n = NOUN[Math.floor(rng() * NOUN.length)];
  return `${a} ${n} ${String(Math.floor(rng() * 90) + 10)}`;
}

function today() { return new Date().toISOString().slice(0, 10); }

export function loadBoard(storage = globalThis.localStorage) {
  try {
    const data = JSON.parse(storage.getItem(KEY) || '{}');
    return data.day === today() ? data.entries : [];
  } catch { return []; }
}

// Adds a result, keeps today's top 10, returns the 1-based rank (or null if outside top 10).
export function addResult(entry, storage = globalThis.localStorage) {
  const entries = loadBoard(storage);
  const row = { name: entry.name, score: entry.score, layer: entry.layer, at: Date.now() };
  entries.push(row);
  entries.sort((a, b) => b.score - a.score || a.at - b.at);
  const top = entries.slice(0, 10);
  storage.setItem(KEY, JSON.stringify({ day: today(), entries: top }));
  const i = top.indexOf(row);
  return i === -1 ? null : i + 1;
}

export function clearBoard(storage = globalThis.localStorage) { storage.removeItem(KEY); }
