// Draws a Battle on a canvas. Positions are eased between battle ticks so motion looks smooth.
// On a tall screen the arena turns so your team fights from the bottom.
import { ROLES } from './heroes.js';
import { DT } from './battle.js';

const GLYPH = {
  vanguard: 'M12 2 4 5v6c0 5 3.4 9.4 8 11 4.6-1.6 8-6 8-11V5z',
  striker: 'M5 19 17 3l2 2L7 21H5zM14 15l5 5-2 1-5-4z',
  ranger: 'M3 21 15 9V5l4-2 2 2-2 4h-4L5 21z',
  mystic: 'M10 3h4v7h7v4h-7v7h-4v-7H3v-4h7z',
  shade: 'M15 2a10 10 0 1 0 7 17A8 8 0 0 1 15 2z',
};
const PATHS = typeof Path2D === 'undefined' ? {} : Object.fromEntries(Object.entries(GLYPH).map(([k, d]) => [k, new Path2D(d)]));
const TEAM = ['#2f8bff', '#ff5a7a'];
const W = 12, H = 5;

export class ArenaView {
  constructor(canvas) {
    this.c = canvas; this.ctx = canvas.getContext('2d');
    this.floats = []; this.flashes = [];
    this.resize();
  }
  resize() {
    const r = this.c.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
    this.c.width = Math.round(r.width * dpr); this.c.height = Math.round(r.height * dpr);
    this.w = r.width; this.h = r.height; this.dpr = dpr;
    this.tall = r.height > r.width * 1.05;
  }
  attach(battle) {
    this.b = battle; this.floats = []; this.flashes = [];
    this.prev = new Map(battle.units.map(u => [u.uid, { x: u.x, y: u.y }]));
  }
  beforeStep() { for (const u of this.b.units) this.prev.set(u.uid, { x: u.x, y: u.y }); }
  afterStep(events) {
    for (const e of events) {
      const d = e.dst != null ? this.b.units[e.dst] : null, s = e.src != null ? this.b.units[e.src] : null;
      if (e.type === 'hit' && d) this.floats.push({ uid: d.uid, text: String(e.amount), color: '#fff', life: 0.9 });
      if (e.type === 'heal' && d) this.floats.push({ uid: d.uid, text: `+${e.amount}`, color: '#7dffc1', life: 0.9 });
      if (e.type === 'kill' && d) this.flashes.push({ x: d.x, y: d.y, life: 0.6, color: TEAM[d.team] });
      if (['dive', 'peel', 'silence', 'shield', 'taunt'].includes(e.type) && s) {
        const word = { dive: 'Leap!', peel: 'Stun!', silence: 'Silence!', shield: 'Shield', taunt: 'Taunt!' }[e.type];
        this.floats.push({ uid: (e.type === 'peel' || e.type === 'silence') && d ? d.uid : s.uid, text: word, color: '#ffd75a', life: 1.1, big: true });
      }
    }
  }
  // map arena coords to screen
  pt(x, y) {
    const pad = 28;
    if (this.tall) return [pad + (y / H) * (this.w - 2 * pad), this.h - pad - (x / W) * (this.h - 2 * pad)];
    return [pad + (x / W) * (this.w - 2 * pad), pad + (y / H) * (this.h - 2 * pad)];
  }
  draw(alpha, dt) {
    const { ctx } = this;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.w, this.h);
    // floor
    ctx.save();
    ctx.strokeStyle = '#ffffff12'; ctx.lineWidth = 1;
    for (let i = 1; i < 6; i++) {
      const [x1, y1] = this.pt(i * 2, 0), [x2, y2] = this.pt(i * 2, H);
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    }
    const [mx1, my1] = this.pt(W / 2, 0), [mx2, my2] = this.pt(W / 2, H);
    ctx.strokeStyle = '#ffffff30'; ctx.setLineDash([6, 6]); ctx.beginPath(); ctx.moveTo(mx1, my1); ctx.lineTo(mx2, my2); ctx.stroke();
    ctx.restore();
    if (!this.b) return;
    const size = Math.max(16, Math.min(28, Math.min(this.w, this.h) / 16));
    // flashes
    for (const f of this.flashes) {
      f.life -= dt; const [x, y] = this.pt(f.x, f.y);
      ctx.save(); ctx.globalAlpha = Math.max(0, f.life / 0.6); ctx.strokeStyle = f.color; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(x, y, size * (2.2 - f.life * 1.5), 0, Math.PI * 2); ctx.stroke(); ctx.restore();
    }
    this.flashes = this.flashes.filter(f => f.life > 0);
    const pos = new Map();
    // fallen fighters first, so the living draw on top of them
    for (const u of [...this.b.units].sort((a, b) => a.alive - b.alive)) {
      const p = this.prev.get(u.uid) || u;
      const ux = p.x + (u.x - p.x) * alpha, uy = p.y + (u.y - p.y) * alpha;
      const [x, y] = this.pt(ux, uy); pos.set(u.uid, [x, y]);
      ctx.save();
      ctx.globalAlpha = !u.alive ? 0.18 : u.stealth > 0 ? 0.45 : 1;
      // body
      ctx.fillStyle = '#0b1a52'; ctx.strokeStyle = TEAM[u.team]; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(x, y, size, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      if (u.shield > 0 && u.alive) { ctx.strokeStyle = '#9fe6ff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, size + 5, 0, Math.PI * 2); ctx.stroke(); }
      // role glyph
      const g = PATHS[u.role];
      if (g) {
        ctx.save(); ctx.translate(x - size * 0.6, y - size * 0.6); ctx.scale(size * 1.2 / 24, size * 1.2 / 24);
        ctx.fillStyle = ROLES[u.role].color; ctx.fill(g); ctx.restore();
      }
      // hp bar
      if (u.alive) {
        const bw = size * 2.2, bx = x - bw / 2, by = y - size - 12;
        ctx.fillStyle = '#00000088'; ctx.fillRect(bx, by, bw, 6);
        ctx.fillStyle = TEAM[u.team]; ctx.fillRect(bx, by, bw * Math.max(0, u.hp / u.maxHp), 6);
      }
      // name and status
      ctx.fillStyle = '#fff'; ctx.font = `600 ${Math.round(size * 0.5)}px system-ui, sans-serif`; ctx.textAlign = 'center';
      if (u.alive) ctx.fillText(u.name, x, y + size + 14);
      const st = u.stun > 0 ? 'stunned' : u.silence > 0 ? 'silenced' : u.taunted > 0 ? 'taunted' : '';
      if (st && u.alive) { ctx.fillStyle = '#ffd75a'; ctx.font = `700 ${Math.round(size * 0.42)}px system-ui, sans-serif`; ctx.fillText(st, x, y + size + 26); }
      ctx.restore();
    }
    // floating text
    for (const f of this.floats) {
      f.life -= dt; const p = pos.get(f.uid); if (!p) continue;
      const rise = (1 - f.life) * 26;
      ctx.save(); ctx.globalAlpha = Math.max(0, Math.min(1, f.life * 2)); ctx.fillStyle = f.color; ctx.textAlign = 'center';
      ctx.font = `${f.big ? 800 : 700} ${Math.round(size * (f.big ? 0.62 : 0.55))}px system-ui, sans-serif`;
      ctx.fillText(f.text, p[0] + (f.big ? 0 : size * 0.8), p[1] - size - 18 - rise); ctx.restore();
    }
    this.floats = this.floats.filter(f => f.life > 0).slice(-40);
  }
}
export { DT };
