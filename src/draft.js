// Draft order and rules. One ban each, then picks in a snake: AI, You, You, AI, AI, You.
// The AI opens, and you get the last pick, so you can always answer its final choice.
import { HERO_IDS } from './heroes.js';
export const ORDER = [
  { side: 'A', type: 'ban' }, { side: 'P', type: 'ban' },
  { side: 'A', type: 'pick' }, { side: 'P', type: 'pick' }, { side: 'P', type: 'pick' },
  { side: 'A', type: 'pick' }, { side: 'A', type: 'pick' }, { side: 'P', type: 'pick' },
];

export class Draft {
  constructor() { this.bans = []; this.P = []; this.A = []; this.turn = 0; this.log = []; }
  get done() { return this.turn >= ORDER.length; }
  get current() { return ORDER[this.turn]; }
  taken(id) { return this.bans.includes(id) || this.P.includes(id) || this.A.includes(id); }
  available() { return HERO_IDS.filter(id => !this.taken(id)); }
  apply(id, note = null) {
    if (this.done) throw new Error('Draft is over');
    if (!HERO_IDS.includes(id) || this.taken(id)) throw new Error(`${id} is not available`);
    const { side, type } = this.current;
    if (type === 'ban') this.bans.push(id); else this[side].push(id);
    this.log.push({ side, type, id, note });
    this.turn++;
    return this;
  }
  clone() {
    const d = new Draft();
    d.bans = [...this.bans]; d.P = [...this.P]; d.A = [...this.A]; d.turn = this.turn; d.log = [...this.log];
    return d;
  }
}
