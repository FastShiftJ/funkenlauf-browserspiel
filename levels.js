'use strict';
/* ===== Funkenlauf – Level-Baukasten und alle 12 Level =====
   Koordinaten in Kacheln (16 px). y ist relativ zur aktuellen Bodenlinie (negativ = höher).
   Ablauf: flat(n) legt Boden an und setzt den Cursor weiter, gap(n) lässt eine Lücke,
   up/down ändern die Bodenhöhe für das nächste flat. Alle Objekte beziehen sich
   (dx) auf den Anfang des zuletzt gesetzten flat/pit/shaft. */

class LB {
  constructor(theme) {
    this.theme = theme; this.cols = {}; this.tiles = {}; this.ents = []; this.hints = [];
    this.x = 0; this.gy = 0; this.s = 0; this.st = { x: 2, y: 0 };
  }
  _t(x, y, c) { this.tiles[x + ',' + y] = c; }
  flat(n) { this.s = this.x; for (let i = 0; i < n; i++) this.cols[this.x + i] = this.gy; this.x += n; return this; }
  gap(n) { this.x += n; return this; }
  up(n) { this.gy -= n; return this; }
  down(n) { this.gy += n; return this; }
  // Grube mit Stacheln am Grund (Steine darüber mit blk setzen)
  pit(n, depth = 4) {
    this.s = this.x;
    for (let i = 0; i < n; i++) { this.cols[this.x + i] = this.gy + depth; this._t(this.x + i, this.gy + depth - 1, '^'); }
    this.x += n; return this;
  }
  // Schacht zum Wandspringen: Boden, linke Wand (mit Eingang), rechte Wand. Danach up(h) + flat() für das Plateau.
  shaft(h, w = 3) {
    this.flat(w + 2);
    for (let y = this.gy - h; y <= this.gy - 3; y++) this._t(this.s, y, '#');
    for (let y = this.gy - h; y <= this.gy - 1; y++) this._t(this.s + w + 1, y, '#');
    return this;
  }
  blk(dx, dy, w, h = 1) { for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) this._t(this.s + dx + i, this.gy + dy + j, '#'); return this; }
  spk(dx, n = 1) { for (let i = 0; i < n; i++) this._t(this.s + dx + i, this.gy - 1, '^'); return this; }
  dsp(dx, dy, n = 1) { for (let i = 0; i < n; i++) this._t(this.s + dx + i, this.gy + dy, 'v'); return this; }
  gear(dx, dy = -2) { this.ents.push({ k: 'gear', x: this.s + dx, y: this.gy + dy }); return this; }
  en(type, dx, dy, o) {
    const y = this.gy + (dy != null ? dy : type === 'fly' ? -3 : -1);
    this.ents.push(Object.assign({ k: 'en', type, x: this.s + dx, y }, o || {})); return this;
  }
  mv(dx, dy, w, axis, range, period, phase = 0) { this.ents.push({ k: 'mv', x: this.s + dx, y: this.gy + dy, w, axis, range, period, phase }); return this; }
  fire(dx, peak, period = 2.6, phase = 0) { this.ents.push({ k: 'fire', x: this.s + dx, y: this.gy + peak, period, phase }); return this; }
  chk(dx) { this.ents.push({ k: 'chk', x: this.s + dx, y: this.gy }); return this; }
  flag(dx) { this.ents.push({ k: 'flag', x: this.s + dx, y: this.gy }); return this; }
  start(dx) { this.st = { x: this.s + dx, y: this.gy }; return this; }
  hint(dx, w, text) { this.hints.push({ x0: this.s + dx, x1: this.s + dx + w, text }); return this; }

  finish(name, o) {
    let minY = 1e9, maxY = -1e9;
    const see = y => { if (y < minY) minY = y; if (y > maxY) maxY = y; };
    for (const k in this.cols) see(this.cols[k]);
    for (const k in this.tiles) see(+k.split(',')[1]);
    for (const e of this.ents) {
      see(e.y);
      if (e.k === 'flag') see(e.y - 3);
      if (e.k === 'mv' && e.axis === 'y') see(e.y + e.range);
    }
    const bottom = maxY + 4;
    let top = minY - 5;
    if (bottom - top + 1 < 14) top = bottom - 13;
    const W = this.x + 1, H = bottom - top + 1, oy = -top;
    const g = [];
    for (let y = 0; y < H; y++) g.push(new Array(W).fill(' '));
    for (const k in this.cols) { const x = +k; for (let y = this.cols[k] + oy; y < H; y++) g[y][x] = '#'; }
    for (const k in this.tiles) { const [x, y] = k.split(',').map(Number); if (x >= 0 && x < W && y + oy >= 0 && y + oy < H) g[y + oy][x] = this.tiles[k]; }
    const ents = this.ents.map(e => Object.assign({}, e, { y: e.y + oy }));
    const gearTotal = ents.filter(e => e.k === 'gear').length;
    const base = W * 16 / 105; // Sekunden reiner Laufzeit
    const mul = (o && o.par) || 1;
    const p3 = Math.round((base * 1.45 + 6) * mul), p2 = Math.round((base * 2.1 + 14) * mul);
    return {
      name, theme: this.theme, w: W, h: H, grid: g.map(r => r.join('')), ents, gearTotal,
      start: { x: this.st.x, y: this.st.y + oy },
      hints: this.hints, par: [p3, p2]
    };
  }
}

const LEVELS = [];
const def = (name, theme, fn, o) => { const b = new LB(theme); fn(b); LEVELS.push(b.finish(name, o)); };

/* ================= WELT 1 · ROSTWERK-FABRIK ================= */

def('Werkstor', 'factory', b => b
  .flat(16).start(2).hint(0, 8, 'LAUFEN: PFEILTASTEN ODER A / D').hint(8, 8, 'SPRINGEN: LEERTASTE').gear(12, -2)
  .gap(2).flat(12).hint(0, 6, 'AUF GEGNER SPRINGEN = BESIEGT').hint(6, 6, 'IN DER LUFT NOCHMAL: DOPPELSPRUNG').en('walk', 8).gear(3, -3)
  .gap(4).flat(10).hint(0, 4, 'STACHELN SIND TÖDLICH!').spk(4, 2).gear(4, -3)
  .gap(3).flat(8).chk(3)
  .up(1).flat(12).blk(3, -3, 4).gear(5, -4).en('walk', 9)
  .gap(3).flat(9).spk(3, 1).spk(6, 1)
  .gap(2).flat(6)
  .down(1).flat(12).en('walk', 3).en('walk', 9).gear(6, -2).mv(12, 0, 3, 'x', 3, 4.5)
  .gap(6).flat(16).spk(5, 3).gear(6, -3).en('walk', 12)
  .gap(3).up(2).flat(8).chk(3).gear(5, -2)
  .gap(3).down(2).flat(10).en('walk', 5).gear(5, -3)
  .gap(3).flat(14).flag(10));

def('Zahnradkeller', 'factory', b => b
  .flat(14).start(2).gear(10, -2)
  .gap(3).flat(10).spk(5, 2).gear(6, -3)
  .gap(3).flat(8).blk(0, -8, 8, 2).en('walk', 5).gear(3, -2)
  .gap(3).flat(6).chk(2).mv(6, 0, 3, 'x', 4, 4.5)
  .gap(7).flat(8).gear(4, -3).en('walk', 5)
  .pit(11, 4).blk(1, 0, 2).blk(5, 0, 2).blk(9, 0, 2).gear(6, -2)
  .flat(11).mv(8, -5, 3, 'y', 4, 5).gear(3, -2)
  .up(5).flat(10).spk(3, 2).gear(4, -3).en('walk', 7)
  .gap(3).flat(8).chk(3).gear(5, -2)
  .gap(3).down(3).flat(12).en('walk', 3).en('walk', 8).gear(6, -3)
  .pit(9, 4).blk(1, 0, 2).blk(6, 0, 2)
  .down(2).flat(10).en('walk', 5)
  .gap(3).flat(8).spk(3, 2).gear(3.5 | 0, -3)
  .gap(3).flat(14).flag(10));

def('Pressen & Pipes', 'factory', b => b
  .flat(14).start(2).gear(10, -2)
  .gap(3).flat(11).hint(0, 6, 'ROTE GEGNER MIT STACHELN: AUSWEICHEN!').en('spike', 6).gear(6, -4)
  .gap(3).flat(12).blk(0, -7, 12, 2).dsp(2, -5).dsp(6, -5).dsp(10, -5).gear(4, -2).en('walk', 6)
  .gap(3).flat(9).chk(3).hint(0, 9, 'WAND-SPRUNG: AN DER WAND RUTSCHEN, DANN LEERTASTE')
  .shaft(7, 3).gear(2, -3).gear(2, -6)
  .up(7).flat(10).chk(2).gear(6, -2)
  .gap(4).flat(8).en('spike', 4)
  .gap(3).flat(6).gear(3, -3)
  .gap(3).down(3).flat(12).blk(0, -7, 12, 2).dsp(3, -5).dsp(7, -5).en('walk', 6)
  .gap(4).flat(10).en('fly', 5, -3).gear(5, -4)
  .pit(10, 4).blk(1, 0, 2).blk(4, -1, 2).blk(7, 0, 2).gear(5, -3)
  .flat(8).chk(3)
  .gap(3).flat(8).en('spike', 4)
  .gap(3).down(1).flat(14).flag(10));

def('Schmelzofen', 'factory', b => b
  .flat(12).start(2).gear(8, -2)
  .gap(3).flat(9).en('walk', 5).spk(2, 1).gear(5, -3)
  .gap(4).flat(8).en('fly', 4, -3)
  .gap(3).flat(10).en('spike', 6).chk(2).gear(6, -4)
  .mv(10, 0, 3, 'x', 4, 4)
  .gap(7).flat(8).en('walk', 4).gear(4, -3)
  .pit(12, 5).mv(0, -1, 3, 'x', 9, 5.5).gear(6, -3)
  .flat(10).spk(3, 2).en('walk', 7)
  .up(2).flat(8).blk(0, -8, 8, 2).dsp(2, -6).dsp(5, -6).gear(4, -2)
  .gap(3).flat(8).chk(3)
  .shaft(8, 3).gear(2, -4).gear(2, -7).en('fly', 2, -5, { r: 0 })
  .up(8).flat(10).gear(5, -2).en('spike', 6)
  .gap(4).flat(7).en('fly', 3, -3)
  .gap(3).down(3).flat(10).spk(3, 2).spk(7, 1).gear(5, -3)
  .pit(12, 4).blk(1, 0, 2).blk(5, -1, 2).blk(9, 0, 2).gear(6, -3)
  .flat(8).chk(2).mv(8, 0, 3, 'x', 3, 4)
  .gap(6).flat(8).en('walk', 4)
  .gap(3).flat(16).flag(11), { par: 1.1 });

/* ================= WELT 2 · DÄCHER DER STADT ================= */

def('Neonviertel', 'city', b => b
  .flat(14).start(2).gear(10, -2)
  .gap(4).up(1).flat(9).en('walk', 5)
  .gap(4).down(1).flat(10).gear(5, -3)
  .gap(5).flat(8).chk(3).gear(4, -3)
  .gap(4).up(2).flat(9).en('fly', 4, -3).gear(4, -4)
  .gap(4).flat(7).blk(2, -3, 3).gear(3, -5)
  .gap(5).down(2).flat(10).en('walk', 4).en('walk', 8)
  .gap(4).flat(8).spk(3, 2).gear(4, -3)
  .gap(4).up(1).flat(9).chk(3).en('fly', 5, -3)
  .gap(4).flat(8).en('walk', 4)
  .mv(8, 0, 3, 'x', 4, 4.5)
  .gap(7).flat(8).gear(4, -2).en('fly', 4, -4)
  .gap(5).down(1).flat(10).en('walk', 5)
  .gap(4).flat(14).flag(10));

def('Antennenwald', 'city', b => b
  .flat(12).start(2).gear(8, -2)
  .gap(3).up(2).flat(7).en('spike', 4)
  .up(2).flat(7).gear(3, -3)
  .up(2).flat(8).en('walk', 4).chk(1)
  .gap(4).down(3).flat(8).gear(4, -3).en('fly', 4, -3)
  .gap(4).flat(9).spk(3, 2).spk(6, 1)
  .gap(5).up(1).flat(8).gear(4, -3)
  .gap(4).flat(10).en('walk', 4).en('spike', 8).chk(2)
  .mv(10, -7, 3, 'y', 7, 6).gear(0, -2)
  .gap(3).up(7).flat(10).gear(5, -2)
  .gap(4).flat(8).en('fly', 4, -3)
  .gap(4).down(2).flat(9).spk(4, 2).gear(4, -3)
  .gap(5).down(2).flat(10).en('walk', 5).chk(2)
  .gap(4).up(2).flat(8).en('spike', 4)
  .gap(4).flat(8).gear(4, -3)
  .gap(5).down(3).flat(16).flag(11), { par: 1.1 });

def('Wolkenkratzer', 'city', b => b
  .flat(12).start(2).gear(8, -2)
  .gap(4).flat(8).en('fly', 4, -3)
  .gap(4).flat(8).chk(3).hint(0, 8, 'HOCH HINAUF: VON WAND ZU WAND SPRINGEN!')
  .shaft(9, 3).gear(2, -4).gear(2, -8).en('fly', 2, -6, { r: 0 })
  .up(9).flat(8).chk(2).gear(4, -2)
  .gap(4).flat(8).en('walk', 4)
  .gap(5).up(1).flat(8).spk(3, 2)
  .gap(4).flat(8).gear(4, -3)
  .shaft(10, 3).gear(2, -4).gear(2, -8)
  .up(10).flat(9).chk(2)
  .gap(4).flat(8).en('fly', 4, -3).gear(4, -4)
  .gap(5).down(2).flat(9).en('spike', 5)
  .gap(4).flat(7).gear(3, -3)
  .gap(4).down(3).flat(8).en('walk', 4)
  .gap(5).down(1).flat(10).chk(2).gear(5, -3)
  .gap(4).flat(8).spk(3, 2)
  .gap(4).down(3).flat(10).en('walk', 5)
  .gap(4).flat(14).flag(10), { par: 1.15 });

def('Skyline-Sprint', 'city', b => b
  .flat(12).start(2).gear(8, -2)
  .gap(5).flat(8).en('fly', 4, -3)
  .gap(5).up(1).flat(7).gear(3, -3)
  .gap(5).down(1).flat(9).spk(4, 2).chk(1)
  .mv(9, 0, 3, 'x', 5, 4)
  .gap(8).flat(8).en('walk', 4).gear(4, -3)
  .gap(5).up(2).flat(8).en('spike', 4)
  .gap(5).flat(7).en('fly', 3, -4).gear(3, -4)
  .gap(5).down(2).flat(9).chk(2)
  .mv(9, 0, 3, 'x', 4, 3.5).mv(17, -1, 3, 'x', 4, 3.5, 3)
  .gap(15).up(1).flat(8).en('walk', 4)
  .gap(5).flat(8).spk(3, 3).gear(5, -3)
  .gap(5).down(1).flat(7).en('fly', 3, -3)
  .gap(5).up(2).flat(8).chk(2).gear(4, -3)
  .gap(5).flat(7).en('spike', 3)
  .gap(5).down(2).flat(9).gear(4, -3)
  .gap(5).flat(8).en('walk', 4).en('fly', 6, -5)
  .gap(5).down(1).flat(16).flag(11), { par: 1.1 });

/* ================= WELT 3 · GLUTKRATER-VULKAN ================= */

def('Aschepfad', 'volcano', b => b
  .flat(14).start(2).gear(10, -2)
  .gap(3).flat(9).fire(-2, -2, 2.6).en('walk', 5).gear(5, -3)
  .gap(4).flat(8).spk(3, 2).gear(4, -3)
  .gap(4).up(1).flat(9).chk(3).fire(-2, -2, 2.4, 1)
  .gap(4).flat(8).en('spike', 4)
  .gap(3).down(1).flat(10).gear(5, -3).en('fly', 5, -3)
  .gap(5).flat(8).fire(-3, -4, 2.8, 0.5).gear(4, -3)
  .gap(4).up(2).flat(9).en('walk', 5).chk(2)
  .gap(4).flat(7).spk(2, 3)
  .gap(4).down(2).flat(10).en('spike', 6).gear(4, -3)
  .gap(3).flat(8).fire(-2, -2, 2.2)
  .gap(4).flat(14).flag(10), { par: 1.05 });

def('Lavabrücken', 'volcano', b => b
  .flat(12).start(2).gear(8, -2)
  .mv(12, 0, 3, 'x', 4, 4.5)
  .gap(7).flat(8).chk(2).fire(-3, -4, 2.8)
  .gap(4).flat(7).en('walk', 4).gear(4, -3)
  .mv(7, 0, 3, 'x', 5, 5).fire(10, -4, 2.6, 0.3)
  .gap(8).flat(8).en('spike', 4)
  .gap(4).up(1).flat(7).gear(3, -3)
  .mv(7, -4, 3, 'y', 4, 4.5)
  .gap(3).up(4).flat(8).chk(3)
  .gap(5).flat(7).en('fly', 3, -3).gear(3, -4)
  .mv(7, 0, 3, 'x', 4, 4).mv(15, 0, 3, 'x', 4, 4, 2).fire(11, -4, 2.8, 0.8)
  .gap(15).down(1).flat(8).en('walk', 4)
  .gap(4).flat(8).spk(3, 3).gear(4, -3)
  .gap(5).down(2).flat(8).chk(2).en('spike', 4)
  .gap(4).flat(7).en('fly', 3, -4).gear(3, -3)
  .gap(5).down(1).flat(16).flag(11), { par: 1.1 });

def('Basaltschacht', 'volcano', b => b
  .flat(12).start(2).gear(8, -2)
  .gap(4).flat(8).en('fly', 4, -3).fire(-2, -4, 2.6)
  .gap(4).flat(8).chk(3).hint(0, 8, 'HEISSE LUFT: DER SCHACHT FÜHRT NACH OBEN!')
  .shaft(8, 3).gear(2, -4).gear(2, -7).en('fly', 2, -6, { r: 0 })
  .up(8).flat(8).en('spike', 4)
  .gap(4).flat(7).chk(2).gear(3, -3)
  .gap(5).up(1).flat(8).fire(-3, -4, 2.4).en('walk', 4)
  .shaft(9, 3).gear(2, -4).gear(2, -8)
  .up(9).flat(8).en('fly', 4, -4).gear(4, -2)
  .gap(5).down(3).flat(8).chk(2)
  .gap(4).flat(8).spk(3, 2).en('spike', 6)
  .gap(5).down(2).flat(8).fire(-3, -4, 2.2).gear(4, -3)
  .gap(4).flat(9).en('walk', 4).en('fly', 7, -4)
  .shaft(7, 3).gear(2, -5)
  .up(7).flat(9).chk(2)
  .gap(5).down(4).flat(8).en('spike', 4)
  .gap(5).flat(16).flag(11), { par: 1.15 });

def('Kraterherz', 'volcano', b => b
  .flat(12).start(2).gear(8, -2)
  .gap(4).flat(8).en('spike', 4).fire(-2, -4, 2.4)
  .gap(5).up(1).flat(7).en('fly', 3, -3)
  .mv(7, 0, 3, 'x', 5, 4).fire(10, -4, 2.2, 0.4)
  .gap(8).flat(8).chk(2).gear(4, -3)
  .gap(5).flat(7).spk(2, 3).en('fly', 4, -4)
  .gap(5).down(1).flat(8).en('walk', 4)
  .mv(8, -5, 3, 'y', 5, 4.5).gear(3, -3)
  .gap(3).up(5).flat(8).chk(3).en('spike', 4)
  .gap(5).flat(7).fire(-3, -4, 2.4).gear(3, -4)
  .mv(7, 0, 3, 'x', 4, 3.5).mv(15, 0, 3, 'x', 4, 3.5, 3).fire(11, -5, 2.6, 1.2)
  .gap(15).flat(8).en('walk', 4).en('fly', 6, -4)
  .shaft(8, 3).gear(2, -4).gear(2, -7).en('fly', 2, -5, { r: 0 })
  .up(8).flat(8).chk(2).en('spike', 5)
  .gap(5).flat(7).gear(3, -3)
  .gap(5).down(3).flat(8).en('fly', 4, -3).spk(2, 2)
  .gap(5).flat(7).fire(-3, -4, 2.2).en('spike', 3)
  .gap(5).down(2).flat(8).chk(2).gear(4, -3)
  .mv(8, 0, 3, 'x', 5, 4).fire(10, -4, 2.4)
  .gap(8).flat(8).en('walk', 4)
  .gap(5).up(1).flat(18).flag(12), { par: 1.2 });

// Zielzeiten (Sekunden) für ★★★ und ★★ – aus Testläufen mit einem Bot abgeleitet
const PARS = [[46, 68], [51, 75], [38, 56], [54, 80], [40, 59], [53, 78], [49, 73], [57, 84], [40, 60], [43, 63], [66, 97], [65, 96]];
LEVELS.forEach((L, i) => { L.par = PARS[i]; });

if (typeof module !== 'undefined') module.exports = { LEVELS };
