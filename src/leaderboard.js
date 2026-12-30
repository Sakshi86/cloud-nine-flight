// Today's booth leaderboard, kept only on this device (localStorage): a generated call sign and points.
const KEY = 'draft-duel:board:v1';
const ADJ = ['Swift', 'Storm', 'Nova', 'Solar', 'Turbo', 'Comet', 'Halo', 'Rapid', 'Lunar', 'Frost', 'Blaze', 'Echo'];
const NOUN = ['Captain', 'Coach', 'Ace', 'Scout', 'Shotcaller', 'Rookie', 'Legend', 'Titan', 'Ranger', 'Pilot', 'Mentor', 'Champ'];

export function callSign(rng = Math.random) {
  return `${ADJ[Math.floor(rng() * ADJ.length)]} ${NOUN[Math.floor(rng() * NOUN.length)]} ${Math.floor(rng() * 90) + 10}`;
}
const today = () => new Date().toISOString().slice(0, 10);

export function loadBoard(storage = globalThis.localStorage) {
  try { const d = JSON.parse(storage.getItem(KEY) || '{}'); return d.day === today() ? d.entries : []; } catch { return []; }
}
export function addResult(entry, storage = globalThis.localStorage) {
  const entries = loadBoard(storage);
  const row = { name: entry.name, score: entry.score, level: entry.level, won: !!entry.won, at: Date.now() };
  entries.push(row);
  entries.sort((a, b) => b.score - a.score || a.at - b.at);
  const top = entries.slice(0, 10);
  storage.setItem(KEY, JSON.stringify({ day: today(), entries: top }));
  const i = top.indexOf(row);
  return i === -1 ? null : i + 1;
}
export function clearBoard(storage = globalThis.localStorage) { storage.removeItem(KEY); }
