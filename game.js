'use strict';
/* ===== Funkenlauf – Engine, Grafik, Audio, Menüs ===== */
(() => {
const VW = 320, VH = 180, TS = 16, PW = 10, PH = 14;
const $ = id => document.getElementById(id);
const cv = $('cv'), ctx = cv.getContext('2d');
ctx.imageSmoothingEnabled = false;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const approach = (v, t, d) => v < t ? Math.min(t, v + d) : Math.max(t, v - d);
function rng(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const R = (g, c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };

const WORLDS = [
  { name: 'Rostwerk-Fabrik', theme: 'factory', col: '#FF7A1A' },
  { name: 'Dächer der Stadt', theme: 'city', col: '#ff5fb0' },
  { name: 'Glutkrater-Vulkan', theme: 'volcano', col: '#ffd23f' }
];
const nLevels = LEVELS.length;
const lvLabel = i => (Math.floor(i / 4) + 1) + '-' + (i % 4 + 1);

/* ---------------- Speicherstand ---------------- */
const SAVE_KEY = 'funkenlauf.save.v1';
let save = { levels: {}, mute: false };
try { const s = JSON.parse(localStorage.getItem(SAVE_KEY)); if (s && s.levels) save = Object.assign(save, s); } catch (e) {}
function persist() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) {} }
const unlocked = i => i === 0 || !!save.levels[i - 1];

/* ---------------- Audio ---------------- */
let AC = null, MG = null;
function actx() {
  if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); MG = AC.createGain(); MG.gain.value = 1; MG.connect(AC.destination); } catch (e) {} }
  if (AC && AC.state === 'suspended') AC.resume().catch(() => {});
  return AC;
}
function tone(f0, f1, d, type, vol, when) {
  if (save.mute) return; const a = actx(); if (!a) return;
  const t = a.currentTime + (when || 0), o = a.createOscillator(), g = a.createGain();
  o.type = type || 'square'; o.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + d);
  g.gain.setValueAtTime(vol || .1, t); g.gain.exponentialRampToValueAtTime(.001, t + d);
  o.connect(g); g.connect(MG); o.start(t); o.stop(t + d + .03);
}
function noise(d, vol) {
  if (save.mute) return; const a = actx(); if (!a) return;
  const n = Math.floor(a.sampleRate * d), b = a.createBuffer(1, n, a.sampleRate), ch = b.getChannelData(0);
  for (let i = 0; i < n; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = a.createBufferSource(), g = a.createGain(); s.buffer = b; g.gain.value = vol; s.connect(g); g.connect(MG); s.start();
}
const SFX = {
  jump() { tone(260, 540, .14, 'square', .08); },
  djump() { tone(400, 800, .13, 'square', .08); },
  wjump() { tone(230, 460, .12, 'sawtooth', .07); },
  land() { tone(130, 60, .05, 'triangle', .07); },
  gear() { tone(880, 1320, .07, 'square', .07); tone(1320, 1760, .1, 'square', .07, .07); },
  stomp() { tone(220, 70, .13, 'square', .11); },
  die() { tone(420, 50, .5, 'sawtooth', .1); noise(.3, .12); },
  chk() { tone(520, 780, .1, 'triangle', .13); tone(780, 1040, .16, 'triangle', .13, .1); },
  win() { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, f, .2, 'square', .08, i * .11)); },
  star(i) { tone(620 + i * 180, 620 + i * 180, .18, 'square', .09); },
  click() { tone(520, 520, .05, 'square', .05); }
};
// kleine Chiptune-Musik pro Welt
const SONGS = [
  { bpm: 138, root: 45, lead: [0, -1, 3, -1, 7, -1, 3, -1, 5, -1, 8, -1, 12, -1, 8, -1, 0, -1, 3, -1, 7, -1, 10, -1, 8, -1, 7, -1, 3, -1, 2, -1], bass: [0, 0, 0, 0, 5, 5, 3, 3] },
  { bpm: 120, root: 48, lead: [12, -1, 7, 9, 12, -1, 14, -1, 16, -1, 14, 12, 9, -1, 7, -1, 12, -1, 9, 7, 5, -1, 7, -1, 9, 12, 14, -1, 12, -1, 9, -1], bass: [0, 0, 5, 5, 7, 7, 5, 5] },
  { bpm: 150, root: 43, lead: [0, 0, -1, 3, 0, -1, 5, -1, 6, -1, 5, 3, 0, -1, -1, -1, 0, 0, -1, 3, 0, -1, 7, -1, 8, -1, 7, 5, 3, -1, -1, -1], bass: [0, 0, 0, 3, 0, 0, 6, 5] }
];
let music = { song: -1, step: 0, next: 0, timer: 0, on: false };
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
function musicTick() {
  if (!music.on || save.mute || paused) return;
  const a = AC; if (!a || a.state !== 'running') return;
  const S = SONGS[music.song], sd = 60 / S.bpm / 2;
  if (music.next < a.currentTime) music.next = a.currentTime + .05;
  while (music.next < a.currentTime + .25) {
    const st = music.step % 32, n = S.lead[st], t = music.next - a.currentTime;
    if (n >= 0) tone(mtof(S.root + 24 + n), mtof(S.root + 24 + n), sd * .9, 'square', .022, t);
    if (st % 4 === 0) tone(mtof(S.root + S.bass[(st / 4) | 0]), mtof(S.root + S.bass[(st / 4) | 0]), sd * 3, 'triangle', .07, t);
    music.next += sd; music.step++;
  }
}
function playMusic(i) { if (music.song !== i) { music.song = i; music.step = 0; music.next = 0; } music.on = true; actx(); }
setInterval(musicTick, 60);

/* ---------------- Pixel-Grafik erzeugen ---------------- */
function icon(rows, pal, sc) {
  const h = rows.length, w = rows[0].length, c = mk(w * sc, h * sc), g = c.getContext('2d');
  rows.forEach((r, y) => [...r].forEach((ch, x) => { if (pal[ch]) R(g, pal[ch], x * sc, y * sc, sc, sc); }));
  return c.toDataURL();
}
const STAR = ['....X....', '....X....', '...XXX...', 'XXXXXXXXX', '.XXXXXXX.', '..XXXXX..', '..XXXXX..', '.XXX.XXX.', '.XX...XX.'];
const ICON = {
  star: icon(STAR, { X: '#FFD23F' }, 8), starOff: icon(STAR, { X: '#3a3556' }, 8),
  starS: icon(STAR, { X: '#FFD23F' }, 1), starOffS: icon(STAR, { X: '#3a3556' }, 1),
  head: icon(['...yy...', '....g...', '.OOOOOO.', 'OOOOOOOO', 'OVVVVVVO', 'OVcVVcVO', 'OVVVVVVO', 'OOOOOOOO', '.dddddd.'],
    { y: '#FFE066', g: '#9aa1c0', O: '#FF7A1A', V: '#171028', c: '#7CF7FF', d: '#C9500A' }, 3)
};

// Zahnrad (pixelgenau), size px, Drehung rot (Radiant)
function gearSprite(size, rot, teeth, cols, hole) {
  const c = mk(size, size), g = c.getContext('2d'), Rr = size / 2, m = new Uint8Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = x + .5 - Rr, dy = y + .5 - Rr, d = Math.hypot(dx, dy), a = Math.atan2(dy, dx) + rot;
    const rr = Rr * (Math.cos(teeth * a) > -0.05 ? 1 : 0.78) - 0.15;
    m[y * size + x] = d <= rr && d >= hole ? 1 : 0;
  }
  const at = (x, y) => x < 0 || y < 0 || x >= size || y >= size ? 0 : m[y * size + x];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (m[y * size + x]) {
    const edge = !at(x - 1, y) || !at(x + 1, y) || !at(x, y - 1) || !at(x, y + 1);
    const dx = x + .5 - Rr, dy = y + .5 - Rr, d = Math.hypot(dx, dy);
    R(g, edge ? cols[2] : (d < Rr * .5 ? cols[1] : (dx + dy < -Rr * .15 ? cols[0] : cols[1])), x, y, 1, 1);
  }
  return c;
}
const GEAR_FR = Array.from({ length: 8 }, (_, i) => gearSprite(12, i / 8 * Math.PI / 4, 8, ['#FFE27A', '#F2A81A', '#8a4a06'], 1.6));
ICON.gear = GEAR_FR[0].toDataURL(); $('gearIc').src = ICON.gear;
const SI = n => '<img class="si" src="' + ICON.starS + '" alt="">'.repeat(1), STARS = n => SI().repeat(n), GI = '<img class="gi" src="' + ICON.gear + '" alt="">';
$('legend').innerHTML = STARS(1) + ' geschafft · ' + STARS(2) + ' schnell · ' + STARS(3) + ' sehr schnell. Zahnräder sammeln zählt extra.';

// Kacheln je Welt
const TILES = {};
function makeTiles(theme) {
  const out = { fill: [], top: [] }, r = rng(theme.length * 131);
  for (let v = 0; v < 3; v++) {
    const f = mk(16, 16), g = f.getContext('2d');
    if (theme === 'factory') {
      R(g, '#434a64', 0, 0, 16, 16); R(g, '#50587a', 0, 0, 16, 1); R(g, '#50587a', 0, 0, 1, 16); R(g, '#2f3449', 0, 15, 16, 1); R(g, '#2f3449', 15, 0, 1, 16);
      for (const [x, y] of [[2, 2], [13, 2], [2, 13], [13, 13]]) R(g, '#8c96b8', x, y, 1, 1);
      if (v === 1) for (let y = 5; y < 12; y += 2) R(g, '#2c3146', 4, y, 8, 1);
      if (v === 2) for (let i = 3; i < 13; i++) { R(g, '#566083', i, i, 1, 1); R(g, '#566083', 15 - i, i, 1, 1); }
    } else if (theme === 'city') {
      R(g, '#5a4577', 0, 0, 16, 16);
      for (let y = 0; y < 16; y += 4) { R(g, '#3d2c55', 0, y + 3, 16, 1); const o = (y / 4) % 2 ? 0 : 4; for (let x = o; x < 16; x += 8) R(g, '#3d2c55', x, y, 1, 3); }
      for (let i = 0; i < 6; i++) R(g, '#6a548a', (r() * 14) | 0, ((r() * 4) | 0) * 4, 3, 2);
      if (v === 1) { R(g, '#2a1f45', 2, 3, 12, 10); R(g, r() < .5 ? '#ffd36a' : '#7fe8ff', 3, 4, 10, 8); R(g, '#2a1f45', 7, 4, 2, 8); R(g, '#2a1f45', 3, 7, 10, 1); R(g, 'rgba(255,255,255,.35)', 3, 4, 3, 2); }
    } else {
      R(g, '#35252d', 0, 0, 16, 16);
      for (let i = 0; i < 26; i++) R(g, r() < .5 ? '#2a1b22' : '#432f39', (r() * 16) | 0, (r() * 16) | 0, 2, 1);
      if (v === 1) { let x = 3, y = 2; for (let i = 0; i < 12; i++) { R(g, '#ff6a1a', x, y, 1, 1); if (i % 3 === 0) R(g, '#ffb03a', x, y, 1, 1); x += r() < .5 ? 1 : 0; y++; if (r() < .4) x += r() < .5 ? 1 : -1; } }
      if (v === 2) { R(g, '#241620', 3, 4, 5, 3); R(g, '#241620', 9, 9, 4, 3); }
    }
    out.fill.push(f);
    const t = mk(16, 16), h = t.getContext('2d'); h.drawImage(f, 0, 0);
    if (theme === 'factory') {
      if (v === 2) { for (let x = 0; x < 16; x++) { const on = ((x + 0) % 8) < 4; R(h, on ? '#FF7A1A' : '#262a3a', x, 0, 1, 3); } R(h, '#14172a', 0, 3, 16, 1); }
      else { R(h, '#b6bedb', 0, 0, 16, 1); R(h, '#8f99be', 0, 1, 16, 1); R(h, '#6a7499', 0, 2, 16, 1); R(h, '#2f3550', 0, 3, 16, 1); }
    } else if (theme === 'city') {
      R(h, '#efe4ff', 0, 0, 16, 1); R(h, '#c3b2ea', 0, 1, 16, 1); R(h, v === 2 ? '#ff4fa0' : '#8f7cba', 0, 2, 16, 1); R(h, '#33224c', 0, 3, 16, 1);
      if (v === 2) R(h, 'rgba(255,79,160,.35)', 0, 4, 16, 1);
    } else {
      R(h, '#9b8490', 0, 0, 16, 1); R(h, '#76616d', 0, 1, 16, 1); R(h, '#ff7a1f', 0, 2, 16, 1); R(h, '#b83a10', 0, 3, 16, 1);
      if (v === 2) for (let x = 2; x < 16; x += 6) { R(h, '#ff6a1a', x, 4, 2, 2); R(h, '#ffb03a', x, 4, 1, 1); }
    }
    out.top.push(t);
  }
  return out;
}
for (const w of WORLDS) TILES[w.theme] = makeTiles(w.theme);

function makeSpike(down) {
  const c = mk(16, 16), g = c.getContext('2d');
  R(g, '#3f4561', 0, 14, 16, 2);
  for (const cx of [4, 12]) for (let y = 4; y < 14; y++) {
    const hw = (y - 4) * .4 + .5;
    for (let x = Math.round(cx - hw); x <= Math.round(cx + hw - .1); x++) R(g, x < cx ? '#eef1fb' : (y < 6 ? '#ff7a7a' : '#98a0be'), x, y, 1, 1);
  }
  if (!down) return c;
  const d = mk(16, 16), h = d.getContext('2d'); h.translate(0, 16); h.scale(1, -1); h.drawImage(c, 0, 0); return d;
}
const SPK = { up: makeSpike(false), down: makeSpike(true) };

/* ---------------- Hintergründe ---------------- */
const BG = {};
function grad(stops, w, h) { const c = mk(w, h), g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, h); stops.forEach(([o, col]) => gr.addColorStop(o, col)); g.fillStyle = gr; g.fillRect(0, 0, w, h); return c; }
function gearFrames(size, teeth, cols, hole, n) { return Array.from({ length: n }, (_, i) => gearSprite(size, i / n * (2 * Math.PI / teeth), teeth, cols, hole)); }
function buildings(c, seed, col, hMin, hMax, wMin, wMax, win, winCols) {
  const g = c.getContext('2d'), r = rng(seed); let x = -10;
  while (x < c.width) {
    const w = wMin + ((r() * (wMax - wMin)) | 0), h = hMin + ((r() * (hMax - hMin)) | 0);
    R(g, col, x, VH - h, w, h);
    if (r() < .35) R(g, col, x + (w >> 1), VH - h - 14, 2, 14);
    if (win) for (let wy = VH - h + 6; wy < VH - 4; wy += 7) for (let wx = x + 3; wx < x + w - 4; wx += 6) if (r() < win) R(g, winCols[(r() * winCols.length) | 0], wx, wy, 3, 4);
    x += w + (r() * 3 | 0);
  }
}
function makeBG(theme) {
  const bg = { theme, layers: [], gears: [], extra: null };
  const r = rng(99);
  if (theme === 'factory') {
    bg.sky = grad([[0, '#10132a'], [1, '#2f1e3c']], VW, VH);
    const far = mk(480, VH), g = far.getContext('2d');
    for (let x = 0; x < 480; x += 60) { R(g, '#191d3a', x + 8, 0, 9, VH); R(g, '#20254a', x + 8, 0, 2, VH); }
    R(g, '#1c2142', 0, 38, 480, 7); R(g, '#242a52', 0, 38, 480, 2); R(g, '#1c2142', 0, 118, 480, 6); R(g, '#242a52', 0, 118, 480, 2);
    for (let x = 0; x < 480; x += 60) { g.strokeStyle = '#1c2142'; g.beginPath(); g.moveTo(x + 12, 45); g.lineTo(x + 72, 118); g.stroke(); }
    bg.layers.push({ c: far, par: .12, bottom: false });
    const near = mk(480, VH); buildings(near, 5, '#22274a', 40, 105, 36, 70, .35, ['#FF7A1A', '#ffb03a', '#a44a10']);
    bg.layers.push({ c: near, par: .42, bottom: true });
    bg.gears = [{ f: gearFrames(88, 12, ['#2d3360', '#252a52', '#1b1f3f'], 12, 12), x: 60, y: 60, par: .24, sp: 1.2 },
      { f: gearFrames(60, 10, ['#303766', '#282e58', '#1d2242'], 8, 12), x: 250, y: 130, par: .24, sp: -1.6 },
      { f: gearFrames(40, 8, ['#353c6e', '#2b3260', '#1f2445'], 6, 12), x: 400, y: 50, par: .24, sp: 2 }];
  } else if (theme === 'city') {
    bg.sky = grad([[0, '#1b1040'], [.45, '#5b2a7c'], [.78, '#d4507a'], [1, '#ffa264']], VW, VH);
    const f = mk(480, VH); buildings(f, 11, '#46307a', 45, 105, 26, 48, .18, ['#6b4fa3', '#8a62b8']); bg.layers.push({ c: f, par: .1, bottom: true });
    const m = mk(480, VH); buildings(m, 21, '#32215f', 40, 120, 28, 54, .25, ['#ffd36a', '#ff7fb0', '#7fe8ff']); bg.layers.push({ c: m, par: .25, bottom: true });
    const n = mk(480, VH); buildings(n, 31, '#1f1443', 55, 130, 34, 62, .3, ['#ffd36a', '#ff5fb0', '#7fe8ff', '#fff']); bg.layers.push({ c: n, par: .45, bottom: true });
    bg.stars = Array.from({ length: 50 }, () => ({ x: r() * VW, y: r() * 100, p: r() * 6 }));
    bg.clouds = Array.from({ length: 5 }, () => ({ x: r() * 480, y: 20 + r() * 80, w: 40 + r() * 50, s: 4 + r() * 6 }));
  } else {
    bg.sky = grad([[0, '#12060e'], [.5, '#3a0f1c'], [.85, '#8c2412'], [1, '#ff6a1a']], VW, VH);
    const far = mk(480, VH), g = far.getContext('2d');
    g.fillStyle = '#2a0e18'; g.beginPath(); g.moveTo(0, 175); g.lineTo(60, 150); g.lineTo(150, 95); g.lineTo(205, 62); g.lineTo(225, 56); g.lineTo(255, 56); g.lineTo(275, 62); g.lineTo(330, 95); g.lineTo(410, 150); g.lineTo(480, 175); g.lineTo(480, 180); g.lineTo(0, 180); g.fill();
    g.fillStyle = '#ff6a1a'; g.fillRect(225, 54, 30, 4); g.fillStyle = '#ffb03a'; g.fillRect(232, 54, 16, 2);
    g.strokeStyle = '#ff5a1a'; g.lineWidth = 2; g.beginPath(); g.moveTo(240, 58); g.lineTo(236, 80); g.lineTo(246, 100); g.lineTo(238, 125); g.stroke();
    bg.layers.push({ c: far, par: .08, bottom: true });
    const mid = mk(480, VH), g2 = mid.getContext('2d'); g2.fillStyle = '#240c14'; g2.beginPath(); g2.moveTo(0, 180);
    for (let x = 0; x <= 480; x += 20) g2.lineTo(x, 130 + (x % 80 === 0 ? 0 : r() * 30)); g2.lineTo(480, 180); g2.fill(); bg.layers.push({ c: mid, par: .22, bottom: true });
    const nr = mk(480, VH), g3 = nr.getContext('2d'); g3.fillStyle = '#180810'; g3.beginPath(); g3.moveTo(0, 180);
    for (let x = 0; x <= 480; x += 30) g3.lineTo(x, 145 + (x % 120 === 0 ? 0 : r() * 25)); g3.lineTo(480, 180); g3.fill(); bg.layers.push({ c: nr, par: .4, bottom: true });
    bg.embers = Array.from({ length: 36 }, () => ({ x: r() * VW, y: r() * VH, v: 8 + r() * 22, p: r() * 6 }));
  }
  return bg;
}
for (const w of WORLDS) BG[w.theme] = makeBG(w.theme);

function drawBG(theme, cx, cy, maxCy, t, dt) {
  const b = BG[theme]; ctx.drawImage(b.sky, 0, 0);
  const oy = Math.round((maxCy - cy) * .12);
  if (b.stars) for (const s of b.stars) { const a = .4 + .6 * Math.abs(Math.sin(t + s.p)); ctx.globalAlpha = a; R(ctx, '#fff', (((Math.round(s.x - cx * .02)) % VW) + VW) % VW, s.y, 1, 1); } ctx.globalAlpha = 1;
  if (theme === 'city') { // Mond
    ctx.fillStyle = 'rgba(255,230,180,.18)'; ctx.beginPath(); ctx.arc(240, 48 + oy * .3, 30, 0, 6.3); ctx.fill();
    R(ctx, '#fff0c4', 232, 40 + oy * .3, 16, 16); R(ctx, '#fff0c4', 230, 42 + oy * .3, 20, 12); R(ctx, '#fff0c4', 234, 38 + oy * .3, 12, 20); R(ctx, '#e8d6a8', 238, 46 + oy * .3, 3, 3);
    for (const c of b.clouds) { const x = ((c.x + t * c.s - cx * .05) % 520 + 520) % 520 - 60; ctx.fillStyle = 'rgba(255,200,230,.14)'; ctx.fillRect(Math.round(x), Math.round(c.y + oy), c.w, 6); ctx.fillRect(Math.round(x) + 8, Math.round(c.y + oy) - 4, c.w * .6, 4); }
  }
  for (const gi of b.gears) {
    const n = gi.f.length, idx = ((Math.floor(t * Math.abs(gi.sp) * 2) % n) + n) % n, f = gi.f[gi.sp > 0 ? idx : (n - idx) % n];
    for (let k = -1; k < 2; k++) { const x = Math.round(gi.x + k * 480 - cx * gi.par); if (x > -100 && x < VW + 100) ctx.drawImage(f, x - f.width / 2, Math.round(gi.y + oy - f.height / 2)); }
  }
  for (const L of b.layers) {
    const w = L.c.width, x0 = -Math.floor((cx * L.par) % w), y = L.bottom ? oy : oy;
    for (let x = x0; x < VW; x += w) ctx.drawImage(L.c, x, y);
  }
  if (b.embers) for (const e of b.embers) { e.y -= e.v * dt; if (e.y < -4) { e.y = VH + 4; e.x = Math.random() * VW; } R(ctx, e.p > 3 ? '#ffb03a' : '#ff6a1a', Math.round(e.x + Math.sin(t * 2 + e.p) * 4), Math.round(e.y), 1, 1); }
}

/* ---------------- Zustand ---------------- */
let scene = 'menu', G = null, paused = false, T = 0, jbuf = 0;
const cam = { x: 0, y: 0 };
const kb = { l: 0, r: 0, j: 0 }, tc = { l: 0, r: 0, j: 0 };
const inp = { get l() { return kb.l || tc.l; }, get r() { return kb.r || tc.r; }, get j() { return kb.j || tc.j; } };

const ENE = { factory: ['#46c6a3', '#2a8c74'], city: ['#e0509a', '#9b2f69'], volcano: ['#d63a2a', '#8c1e14'] };

function build(L) {
  const o = { ens: [], gears: [], chks: [], movers: [], fires: [], flag: null };
  for (const e of L.ents) {
    if (e.k === 'gear') o.gears.push({ x: e.x * TS + 8, y: e.y * TS + 8, got: false, ph: Math.random() * 6 });
    else if (e.k === 'en') {
      const n = { type: e.type, dead: false, dir: Math.random() < .5 ? -1 : 1, t: Math.random() * 6, w: 12, h: 10, stomp: e.type !== 'spike' };
      if (e.type === 'fly') { n.bx = e.x * TS + 8; n.by = e.y * TS + 8; n.range = (e.r != null ? e.r : 3) * TS; n.x = n.bx - 6; n.y = n.by - 5; }
      else { n.h = e.type === 'walk' ? 10 : 12; n.spd = e.type === 'walk' ? 28 : 34; n.x = e.x * TS + 2; n.y = (e.y + 1) * TS - n.h; n.x0 = n.x; n.pr = e.type === 'spike' ? 38 : 1e9; }
      o.ens.push(n);
    }
    else if (e.k === 'mv') o.movers.push({ x0: e.x * TS, y0: e.y * TS, w: e.w * TS, axis: e.axis, range: e.range * TS, period: e.period, phase: e.phase, t: 0, x: e.x * TS, y: e.y * TS, dx: 0, dy: 0 });
    else if (e.k === 'fire') o.fires.push({ x: e.x * TS + 8, yTop: e.y * TS + 8, period: e.period, phase: e.phase, y: 9999, vis: false });
    else if (e.k === 'chk') o.chks.push({ x: e.x * TS + 8, y: e.y * TS, on: false });
    else if (e.k === 'flag') o.flag = { x: e.x * TS + 8, y: e.y * TS };
  }
  return o;
}

function tileAt(tx, ty) {
  const L = G.L;
  if (tx < 0 || tx >= L.w) return '#';
  if (ty < 0 || ty >= L.h) return ' ';
  return L.grid[ty][tx];
}
const solidPx = (x, y) => tileAt(Math.floor(x / TS), Math.floor(y / TS)) === '#';

function newPlayer(cp) {
  return { x: cp.x, y: cp.y, vx: 0, vy: 0, face: 1, onGround: false, dj: true, jumping: false, coy: 0, wt: 0, lw: 0, wall: 0, lock: 0, inv: 1.2, ride: null, at: 0, dead: false };
}

function startLevel(i) {
  const L = LEVELS[i], o = build(L);
  const cp = { x: L.start.x * TS + 3, y: L.start.y * TS - PH };
  G = Object.assign({ i, L, st: 'play', stT: 0, time: 0, anim: 0, lives: 3, got: 0, cp, parts: [], shake: 0, hint: '' }, o);
  G.p = newPlayer(cp); G.p.inv = 0;
  jbuf = 0; paused = false; scene = 'game';
  cam.x = 0; cam.y = 0; camUpdate(0, true);
  document.body.classList.add('ingame'); showScreen(null); layout();
  playMusic(Math.floor(i / 4));
  const bn = $('banner'); bn.innerHTML = 'LEVEL ' + lvLabel(i) + '<small>' + L.name.toUpperCase() + '</small>';
  bn.classList.remove('show'); void bn.offsetWidth; bn.classList.add('show');
  $('lname').textContent = lvLabel(i) + ' ' + L.name;
  hudLives(); $('gcount').textContent = '0/' + L.gearTotal;
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
}

/* ---------------- Partikel ---------------- */
function burst(x, y, n, cols, sp, life, grav, size) {
  for (let k = 0; k < n; k++) {
    const a = Math.random() * 6.283, s = sp * (.3 + Math.random() * .7);
    G.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - sp * .3, life: life * (.6 + Math.random() * .6), max: life, c: cols[(Math.random() * cols.length) | 0], s: size || 2, g: grav == null ? 300 : grav });
  }
}
function updParts(dt) {
  const P = G.parts;
  for (let i = P.length - 1; i >= 0; i--) { const p = P[i]; p.life -= dt; if (p.life <= 0) { P.splice(i, 1); continue; } p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; }
}

/* ---------------- Physik ---------------- */
const RUN = 105, ACC_G = 1300, ACC_A = 850, FRIC = 1600, GR = 1000, JV = 330, DJV = 290, WJV = 310, WJX = 135, MAXF = 420, WSL = 55;

function moveX(p, dx) {
  p.x += dx;
  const y0 = Math.floor(p.y / TS), y1 = Math.floor((p.y + PH - .01) / TS);
  if (dx > 0) { const tx = Math.floor((p.x + PW) / TS); for (let ty = y0; ty <= y1; ty++) if (tileAt(tx, ty) === '#') { p.x = tx * TS - PW; p.vx = 0; return; } }
  else if (dx < 0) { const tx = Math.floor(p.x / TS); for (let ty = y0; ty <= y1; ty++) if (tileAt(tx, ty) === '#') { p.x = (tx + 1) * TS; p.vx = 0; return; } }
}
function moveY(p, dy) {
  const oldB = p.y + PH; p.y += dy; p.onGround = false;
  const x0 = Math.floor(p.x / TS), x1 = Math.floor((p.x + PW - .01) / TS);
  if (dy > 0) {
    const ty = Math.floor((p.y + PH) / TS);
    for (let tx = x0; tx <= x1; tx++) if (tileAt(tx, ty) === '#') { p.y = ty * TS - PH; p.vy = 0; p.onGround = true; break; }
    if (!p.onGround) for (const m of G.movers) {
      if (p.x + PW > m.x + 1 && p.x < m.x + m.w - 1 && oldB <= m.y + 3 + Math.abs(m.dy) && p.y + PH >= m.y) { p.y = m.y - PH; p.vy = 0; p.onGround = true; p.ride = m; break; }
    }
  } else if (dy < 0) {
    const ty = Math.floor(p.y / TS);
    for (let tx = x0; tx <= x1; tx++) if (tileAt(tx, ty) === '#') { p.y = (ty + 1) * TS; p.vy = 0; break; }
  }
}
function touching(p, dir) {
  const x = dir > 0 ? p.x + PW + .6 : p.x - .6;
  return solidPx(x, p.y + 3) || solidPx(x, p.y + PH - 3);
}
const hit = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

function updateMovers(dt) {
  for (const m of G.movers) {
    const px = m.x, py = m.y; m.t += dt;
    const u = .5 - .5 * Math.cos(6.2832 * m.t / m.period + m.phase);
    if (m.axis === 'x') { m.x = m.x0 + m.range * u; m.y = m.y0; } else { m.x = m.x0; m.y = m.y0 + m.range * u; }
    m.dx = m.x - px; m.dy = m.y - py;
  }
}

function updatePlayer(dt) {
  const p = G.p, dir = (inp.r ? 1 : 0) - (inp.l ? 1 : 0);
  jbuf = Math.max(0, jbuf - dt); p.coy -= dt; p.wt -= dt; p.lock -= dt; p.inv -= dt;
  if (p.ride && p.onGround) { moveX(p, p.ride.dx); p.y = p.ride.y - PH; }
  p.ride = null;
  p.wall = 0;
  if (!p.onGround) { if (touching(p, -1)) p.wall = -1; else if (touching(p, 1)) p.wall = 1; }
  if (p.wall) { p.wt = .1; p.lw = p.wall; }
  if (p.lock <= 0) { p.vx = approach(p.vx, dir * RUN, (p.onGround ? (dir ? ACC_G : FRIC) : (dir ? ACC_A : 350)) * dt); }
  if (dir && p.lock <= 0) p.face = dir;
  if (p.onGround) { p.coy = .1; p.dj = true; }
  if (jbuf > 0) {
    if (p.coy > 0) { p.vy = -JV; p.coy = 0; jbuf = 0; p.jumping = true; p.onGround = false; SFX.jump(); burst(p.x + 5, p.y + PH, 4, ['#cfd3e6', '#8a90ad'], 40, .3, 100, 1); }
    else if (p.wt > 0) { p.vx = -p.lw * WJX; p.vy = -WJV; p.lock = .16; p.face = -p.lw; p.dj = true; p.wt = 0; jbuf = 0; p.jumping = true; SFX.wjump(); burst(p.x + 5 + p.lw * 5, p.y + 7, 6, ['#FF7A1A', '#FFE066'], 70, .3, 50, 1); }
    else if (p.dj) { p.vy = -DJV; p.dj = false; jbuf = 0; p.jumping = true; SFX.djump(); burst(p.x + 5, p.y + PH, 8, ['#FF7A1A', '#FFE066', '#fff'], 60, .35, 120, 1); }
  }
  if (p.jumping && !inp.j && p.vy < -120) { p.vy = -120; p.jumping = false; }
  if (p.vy >= 0) p.jumping = false;
  p.vy = Math.min(MAXF, p.vy + GR * dt);
  if (p.wall && p.vy > WSL && dir !== -p.wall) { p.vy = WSL; if (Math.random() < .25) burst(p.x + 5 + p.wall * 5, p.y + 6, 1, ['#FF7A1A', '#FFE066'], 30, .25, 80, 1); }
  const wasG = p.onGround, vy0 = p.vy;
  moveX(p, p.vx * dt); moveY(p, p.vy * dt);
  if (p.onGround && !wasG && vy0 > 170) { SFX.land(); burst(p.x + 5, p.y + PH, 5, ['#cfd3e6', '#8a90ad'], 50, .3, 80, 1); }
  p.at += dt * Math.abs(p.vx) / RUN;
  if (p.onGround && Math.abs(p.vx) > 60 && Math.random() < .12) burst(p.x + 5 - p.face * 4, p.y + PH - 1, 1, ['#FF7A1A', '#FFE066'], 24, .3, 40, 1);
}

function updateEnemies(dt) {
  for (const e of G.ens) {
    if (e.dead) continue; e.t += dt;
    if (e.type === 'fly') { e.x = e.bx + Math.sin(e.t * .9) * e.range - 6; e.y = e.by + Math.sin(e.t * 2.3) * 5 - 5; e.dir = Math.cos(e.t * .9) >= 0 ? 1 : -1; if (e.range === 0) e.dir = G.p.x > e.x ? 1 : -1; }
    else {
      e.x += e.dir * e.spd * dt;
      if (e.x > e.x0 + e.pr) e.dir = -1; else if (e.x < e.x0 - e.pr) e.dir = 1;
      const fx = e.dir > 0 ? e.x + e.w + 1 : e.x - 1;
      if (solidPx(fx, e.y + e.h - 3) || !solidPx(fx, e.y + e.h + 2)) { e.dir = -e.dir; e.x += e.dir * e.spd * dt * 2; }
    }
  }
  for (const f of G.fires) {
    const AIR = 1.5, ph = ((G.anim + f.phase) % f.period) / AIR, bot = G.L.h * TS;
    if (ph < 1) { f.y = bot - (bot - f.yTop) * 4 * ph * (1 - ph); f.vis = f.y < bot - 8; } else f.vis = false;
    if (f.vis && Math.random() < .5) burst(f.x, f.y + 4, 1, ['#ff6a1a', '#ffb03a', '#c82d0a'], 18, .35, -20, 2);
  }
}

function killY() { return G.L.theme === 'volcano' ? G.L.h * TS - 22 : G.L.h * TS + 12; }

function checkHazards() {
  const g = G, p = g.p;
  if (p.y > killY()) return die();
  const r = { x: p.x + 1, y: p.y + 2, w: PW - 2, h: PH - 3 };
  for (let ty = Math.floor(r.y / TS); ty <= Math.floor((r.y + r.h) / TS); ty++) for (let tx = Math.floor(r.x / TS); tx <= Math.floor((r.x + r.w) / TS); tx++) {
    const c = tileAt(tx, ty);
    if (c === '^' && hit(r, { x: tx * TS + 3, y: ty * TS + 7, w: 10, h: 9 })) return die();
    if (c === 'v' && hit(r, { x: tx * TS + 3, y: ty * TS, w: 10, h: 9 })) return die();
  }
  for (const f of g.fires) if (f.vis && hit(r, { x: f.x - 4, y: f.y - 4, w: 8, h: 8 })) return die();
  for (const e of g.ens) {
    if (e.dead) continue;
    if (hit(r, e)) {
      if (e.stomp && p.vy > 0 && (p.y + PH) - e.y < 9) {
        e.dead = true; p.vy = inp.j ? -300 : -210; p.dj = true; p.jumping = inp.j; SFX.stomp();
        burst(e.x + 6, e.y + 5, 14, [ENE[g.L.theme][0], ENE[g.L.theme][1], '#fff', '#FFE066'], 120, .5, 300, 2); g.shake = .12;
      } else if (p.inv <= 0) return die();
    }
  }
  for (const c of g.chks) if (!c.on && hit(r, { x: c.x - 7, y: c.y - 26, w: 14, h: 26 })) {
    c.on = true; g.cp = { x: c.x - 5, y: c.y - PH }; SFX.chk(); burst(c.x, c.y - 22, 16, ['#FF7A1A', '#FFE066', '#fff'], 90, .6, 120, 2);
  }
  for (const gr of g.gears) if (!gr.got && hit(r, { x: gr.x - 6, y: gr.y - 6, w: 12, h: 12 })) {
    gr.got = true; g.got++; SFX.gear(); burst(gr.x, gr.y, 10, ['#FFE27A', '#F2A81A', '#fff'], 80, .45, 100, 2);
    $('gcount').textContent = g.got + '/' + g.L.gearTotal;
  }
  if (g.flag && hit(r, { x: g.flag.x - 7, y: g.flag.y - 42, w: 14, h: 42 })) win();
}

function die() {
  const g = G; if (g.st !== 'play') return;
  g.lives--; g.st = 'dead'; g.stT = 1.0; g.p.dead = true; g.shake = .35; SFX.die();
  burst(g.p.x + 5, g.p.y + 7, 26, ['#FF7A1A', '#FFE066', '#fff', '#9aa1c0', '#C9500A'], 170, .9, 380, 2);
  hudLives();
}
function respawn() {
  const g = G; g.p = newPlayer(g.cp); g.st = 'play'; jbuf = 0; camUpdate(0, true);
  burst(g.p.x + 5, g.p.y + 7, 14, ['#FF7A1A', '#FFE066', '#fff'], 80, .5, 0, 2);
}

function starsFor(L, t) { return t <= L.par[0] ? 3 : t <= L.par[1] ? 2 : 1; }
function win() {
  const g = G; if (g.st !== 'play') return;
  g.st = 'win'; g.stT = 0; SFX.win(); g.p.vx = 0;
  g.stars = starsFor(g.L, g.time);
  const prev = save.levels[g.i], isBest = !prev || g.time < prev.time;
  g.newBest = isBest && !!prev;
  save.levels[g.i] = { stars: Math.max(g.stars, prev ? prev.stars : 0), time: prev ? Math.min(prev.time, g.time) : g.time, gears: Math.max(g.got, prev ? prev.gears : 0) };
  persist();
  for (let k = 0; k < 3; k++) burst(g.flag.x, g.flag.y - 36, 24, ['#FF7A1A', '#FFE066', '#fff', '#7CF7FF', '#ff5fb0'], 160, 1.2, 160, 2);
}

function showResult() {
  const g = G, L = g.L;
  $('rTitle').textContent = g.i === nLevels - 1 ? 'KRATER BEZWUNGEN!' : 'GESCHAFFT!';
  $('rName').textContent = 'LEVEL ' + lvLabel(g.i) + ' · ' + L.name.toUpperCase();
  const st = $('rStars'); st.innerHTML = '';
  for (let k = 0; k < 3; k++) { const im = new Image(); im.src = ICON.star; im.className = k < g.stars ? '' : 'dim'; st.appendChild(im); if (k < g.stars) setTimeout(() => { im.classList.add('pop'); SFX.star(k); }, 350 + k * 450); else im.style.opacity = .35, im.style.transform = 'scale(.8)'; }
  const best = save.levels[g.i];
  $('rStats').innerHTML = 'ZEIT: <b>' + g.time.toFixed(2) + ' s</b>' + (g.newBest ? ' <span class="nb">NEUE BESTZEIT!</span>' : '') +
    '<br>BESTZEIT: <b>' + best.time.toFixed(2) + ' s</b>' +
    '<br>ZAHNRÄDER: <b>' + g.got + '/' + L.gearTotal + '</b>' + (g.got === L.gearTotal ? ' <span class="nb">ALLE!</span>' : '') +
    '<br>' + STARS(2) + ' UNTER ' + L.par[1] + ' s · ' + STARS(3) + ' UNTER ' + L.par[0] + ' s';
  $('rNext').style.display = g.i < nLevels - 1 ? '' : 'none';
  showScreen('sc-result'); $('rNext').focus && ($(g.i < nLevels - 1 ? 'rNext' : 'rAgain').focus());
}

/* ---------------- Update ---------------- */
function camUpdate(dt, snap) {
  const L = G.L, p = G.p;
  const tx = clamp(p.x + PW / 2 - VW / 2 + p.face * 22, 0, L.w * TS - VW);
  const ty = clamp(p.y + PH / 2 - VH * .55, 0, L.h * TS - VH);
  if (snap) { cam.x = tx; cam.y = ty; }
  else { cam.x += (tx - cam.x) * Math.min(1, dt * 5); cam.y += (ty - cam.y) * Math.min(1, dt * 4.5); }
}

function updateGame(dt) {
  const g = G; if (paused) return;
  if (g.st === 'play') {
    g.time += dt; g.anim += dt;
    updateMovers(dt); updatePlayer(dt); updateEnemies(dt); checkHazards();
    const cx = (g.p.x + 5) / TS | 0; let h = '';
    for (const hh of g.L.hints) if (cx >= hh.x0 && cx < hh.x1) { h = hh.text; break; }
    if (h !== g.hint) { g.hint = h; const el = $('hint'); el.textContent = document.body.classList.contains('touch') ? h.replace('LAUFEN: PFEILTASTEN ODER A / D', 'LAUFEN: LINKS-/RECHTS-KNOPF').replace(/LEERTASTE/g, 'SPRUNG-KNOPF') : h; el.style.display = h ? 'block' : 'none'; }
  } else if (g.st === 'dead') {
    g.stT -= dt; g.anim += dt * .3;
    if (g.stT <= 0) { if (g.lives > 0) respawn(); else { g.st = 'over'; showScreen('sc-over'); $('oAgain').focus(); } }
  } else if (g.st === 'win') {
    g.stT += dt; g.anim += dt; g.p.vx = 0; g.p.vy = Math.min(MAXF, g.p.vy + GR * dt); moveY(g.p, g.p.vy * dt);
    if (g.stT > 1.3 && !g.shown) { g.shown = true; showResult(); }
  }
  updParts(dt); g.shake = Math.max(0, g.shake - dt);
  if (g.st !== 'over') camUpdate(dt, false);
  if (g.st === 'play' || g.st === 'win') $('timer').textContent = g.time.toFixed(1);
}

/* ---------------- Zeichnen ---------------- */
function drawRobot(x, y, face, state, t, fr) {
  ctx.save(); ctx.translate(Math.round(x) + 5, Math.round(y) - 2); ctx.scale(face, 1);
  const r = (c, u, v, w, h) => R(ctx, c, u - 7, v, w, h);
  const spark = ['#FFE066', '#FF7A1A', '#fff'][Math.floor(t * 14) % 3];
  r(spark, 6, 0, 2, 2); r('#9aa1c0', 6, 2, 2, 2);
  r('#C9500A', 3, 4, 8, 6); r('#FF7A1A', 3, 4, 8, 5); r('#FFB066', 4, 4, 5, 1);
  r('#171028', 4, 5, 6, 4);
  const blink = (t % 3.2) < .12;
  r('#7CF7FF', 8, blink ? 7 : 6, 2, blink ? 1 : 2); r('#7CF7FF', 5, blink ? 7 : 6, 1, blink ? 1 : 2);
  r('#9aa1c0', 4, 10, 6, 3); r('#d4d9ee', 4, 10, 6, 2); r('#FF7A1A', 6, 11, 2, 1);
  const sw = state === 'run' ? [1, 0, -1, 0][fr] : 0, up = state === 'fall' || state === 'wall';
  r('#8a90ad', 2, up ? 8 : 10 + sw, 2, 3); r('#8a90ad', 10, up ? 8 : 10 - sw, 2, 3);
  if (state === 'run') { r('#5b6180', 4 + [-1, 0, 1, 0][fr], 13, 2, 3 - (fr === 0 ? 1 : 0)); r('#5b6180', 8 + [1, 0, -1, 0][fr], 13, 2, 3 - (fr === 2 ? 1 : 0)); }
  else if (state === 'jump') { r('#5b6180', 3, 13, 2, 2); r('#5b6180', 9, 13, 2, 2); }
  else { r('#5b6180', 4, 13, 2, 3); r('#5b6180', 8, 13, 2, 3); }
  ctx.restore();
}
function drawEnemy(e, t, theme) {
  const [c1, c2] = ENE[theme], x = Math.round(e.x), y = Math.round(e.y), fl = e.dir;
  ctx.save(); ctx.translate(x + e.w / 2, y); ctx.scale(fl, 1);
  const r = (c, u, v, w, h) => R(ctx, c, u - 6, v, w, h);
  if (e.type === 'fly') {
    const fl2 = Math.floor(t * 18) % 2;
    r('#cfd3e6', 2 + fl2, 0, 8 - fl2 * 2, 1);
    r(c2, -2, 2 + fl2 * 2, 3, 2); r(c2, 11, 2 + fl2 * 2, 3, 2);
    r(c1, 1, 2, 10, 6); r(c1, 3, 1, 6, 1); r(c2, 3, 8, 6, 1); r(c2, 1, 6, 10, 2);
    r('#fff', 6, 3, 4, 3); r('#1a1030', 8, 4, 2, 2); r('#1a1030', 5, 2, 6, 1);
  } else if (e.type === 'walk') {
    const s = Math.floor(t * 8) % 2;
    r(c1, 0, 1, 12, 7); r(c1, 2, 0, 8, 1); r(c2, 0, 6, 12, 2); r('#fff', 7, 2, 4, 4); r('#1a1030', 9, 3, 2, 2); r('#1a1030', 6, 1, 6, 1);
    r('#2b2f44', 1 + s, 8, 4, 2); r('#2b2f44', 7 - s, 8, 4, 2);
  } else {
    const s = Math.floor(t * 8) % 2;
    for (const k of [2, 6, 10]) { r('#ff4b4b', k, 0, 2, 1); r('#ff4b4b', k - 1, 1, 4, 1); r('#a01818', k - 1, 2, 4, 1); }
    r('#3a3f5c', 0, 3, 12, 7); r('#2a2e46', 0, 8, 12, 2); r('#fff', 7, 4, 4, 3); r('#d01818', 9, 5, 2, 2); r('#1a1030', 6, 3, 6, 1);
    r('#1a1c2c', 1 + s, 10, 4, 2); r('#1a1c2c', 7 - s, 10, 4, 2);
  }
  ctx.restore();
}
function drawTiles(cx, cy, L) {
  const T = TILES[L.theme], x0 = Math.floor(cx / TS), x1 = Math.floor((cx + VW) / TS), y0 = Math.max(0, Math.floor(cy / TS)), y1 = Math.min(L.h - 1, Math.floor((cy + VH) / TS));
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
    const c = tileAt(tx, ty), px = tx * TS - cx, py = ty * TS - cy;
    if (c === '#') {
      const v = ((tx * 7 + ty * 13) ^ (tx * ty)) % 3 + 3; const vi = ((v % 3) + 3) % 3;
      const open = tileAt(tx, ty - 1) !== '#';
      ctx.drawImage(open ? T.top[vi] : T.fill[vi], px, py);
      if (tileAt(tx - 1, ty) !== '#' && tx > 0) R(ctx, 'rgba(255,255,255,.18)', px, py + (open ? 3 : 0), 1, open ? 13 : 16);
      if (tileAt(tx + 1, ty) !== '#' && tx < L.w - 1) R(ctx, 'rgba(0,0,0,.28)', px + 15, py + (open ? 3 : 0), 1, open ? 13 : 16);
      if (tileAt(tx, ty + 1) !== '#') R(ctx, 'rgba(0,0,0,.35)', px, py + 14, 16, 2);
    } else if (c === '^') ctx.drawImage(SPK.up, px, py);
    else if (c === 'v') ctx.drawImage(SPK.down, px, py);
  }
}
function drawLava(cx, cy, L, t) {
  const top = L.h * TS - 26 - cy; if (top > VH) return;
  for (let x = 0; x < VW; x += 2) {
    const h = Math.sin((x + cx) * .08 + t * 2.5) * 2 + Math.sin((x + cx) * .21 - t * 3) * 1.2;
    const y = Math.round(top + h);
    R(ctx, '#ffb03a', x, y, 2, 2); R(ctx, '#ff6a1a', x, y + 2, 2, 5); R(ctx, '#e03a10', x, y + 7, 2, VH);
  }
  for (let i = 0; i < 6; i++) { const x = ((i * 67 + t * 12 + cx * .6) % (VW + 20)) - 10; R(ctx, '#ffd36a', Math.round(x), Math.round(top + 9 + (i % 3) * 5), 6, 1); }
}
function drawGame() {
  const g = G, L = g.L, t = T;
  let cx = Math.round(cam.x), cy = Math.round(cam.y);
  if (g.shake > 0) { cx += Math.round((Math.random() - .5) * g.shake * 24); cy += Math.round((Math.random() - .5) * g.shake * 24); }
  drawBG(L.theme, cx, cy, Math.max(0, L.h * TS - VH), t, 1 / 60);
  if (L.theme === 'volcano') drawLava(cx, cy, L, t);
  drawTiles(cx, cy, L);
  ctx.save(); ctx.translate(-cx, -cy);
  for (const m of g.movers) {
    const x = Math.round(m.x), y = Math.round(m.y);
    R(ctx, '#2b2f46', x, y + 1, m.w, 7); R(ctx, '#59618a', x, y, m.w, 5); R(ctx, '#aab3d6', x, y, m.w, 1); R(ctx, '#3a4062', x, y + 4, m.w, 1);
    for (let k = 0; k < m.w; k += 8) R(ctx, (k / 8) % 2 ? '#262a3a' : '#FF7A1A', x + k, y + 5, 8, 2);
    ctx.globalAlpha = .55 + .35 * Math.sin(t * 20); R(ctx, '#FFE066', x + 4, y + 8, m.w - 8, 1); ctx.globalAlpha = 1;
  }
  for (const c of g.chks) {
    R(ctx, '#8a90ad', c.x - 1, c.y - 18, 2, 18); R(ctx, '#5b6180', c.x - 4, c.y - 3, 8, 3);
    R(ctx, '#2a2f48', c.x - 4, c.y - 25, 8, 8);
    if (c.on) { ctx.globalAlpha = .22 + .1 * Math.sin(t * 8); ctx.fillStyle = '#FF7A1A'; ctx.beginPath(); ctx.arc(c.x, c.y - 21, 12, 0, 6.3); ctx.fill(); ctx.globalAlpha = 1; R(ctx, '#FF7A1A', c.x - 3, c.y - 24, 6, 6); R(ctx, '#FFE066', c.x - 2, c.y - 23, 2, 2); }
    else R(ctx, '#4a5070', c.x - 3, c.y - 24, 6, 6);
  }
  if (g.flag) {
    const f = g.flag; R(ctx, '#5b6180', f.x - 5, f.y - 3, 10, 3); R(ctx, '#d4d9ee', f.x - 1, f.y - 40, 2, 38); R(ctx, '#FFD23F', f.x - 2, f.y - 43, 4, 3);
    for (let k = 0; k < 14; k++) { const yo = Math.round(Math.sin(t * 6 + k * .55) * 1.6); R(ctx, '#FF7A1A', f.x + 1 + k, f.y - 39 + yo, 1, 9); R(ctx, '#FFA55E', f.x + 1 + k, f.y - 39 + yo, 1, 2); R(ctx, '#C9500A', f.x + 1 + k, f.y - 32 + yo, 1, 2); }
    R(ctx, '#fff', f.x + 6, f.y - 36 + Math.round(Math.sin(t * 6 + 3.3) * 1.6), 3, 3); R(ctx, '#FF7A1A', f.x + 7, f.y - 35 + Math.round(Math.sin(t * 6 + 3.5) * 1.6), 1, 1);
  }
  for (const gr of g.gears) if (!gr.got) { const f = GEAR_FR[Math.floor(t * 8 + gr.ph) % 8]; ctx.drawImage(f, Math.round(gr.x - 6), Math.round(gr.y - 6 + Math.sin(t * 3 + gr.ph) * 1.6)); }
  for (const e of g.ens) if (!e.dead) drawEnemy(e, t, L.theme);
  for (const f of g.fires) if (f.vis) {
    const x = Math.round(f.x), y = Math.round(f.y);
    ctx.globalAlpha = .3; ctx.fillStyle = '#ff6a1a'; ctx.beginPath(); ctx.arc(x, y, 9, 0, 6.3); ctx.globalAlpha = .3; ctx.fill(); ctx.globalAlpha = 1;
    R(ctx, '#c82d0a', x - 4, y - 3, 8, 6); R(ctx, '#c82d0a', x - 3, y - 4, 6, 8); R(ctx, '#ff6a1a', x - 3, y - 3, 6, 6); R(ctx, '#ff6a1a', x - 2, y - 4, 4, 8); R(ctx, '#ffd36a', x - 2, y - 2, 4, 4); R(ctx, '#fff', x - 1, y - 1, 2, 2);
  }
  const p = g.p;
  if (!p.dead && !(p.inv > 0 && Math.floor(t * 20) % 2)) {
    let st = 'idle';
    if (!p.onGround) st = p.wall && p.vy > 0 ? 'wall' : p.vy < 0 ? 'jump' : 'fall';
    else if (Math.abs(p.vx) > 12) st = 'run';
    drawRobot(p.x, p.y, p.face, st, t, Math.floor(p.at * 2.2) % 4);
  }
  for (const q of g.parts) { ctx.globalAlpha = clamp(q.life / q.max * 1.4, 0, 1); R(ctx, q.c, Math.round(q.x), Math.round(q.y), q.s, q.s); } ctx.globalAlpha = 1;
  ctx.restore();
}

let menuT = 0, menuTheme = 0;
function drawMenu(dt) {
  menuT += dt;
  const th = WORLDS[menuTheme].theme; if (menuT > 9) { menuT = 0; menuTheme = (menuTheme + 1) % 3; }
  const cx = T * 38;
  drawBG(th, cx, 0, 0, T, dt);
  const Tl = TILES[th], gy = 140;
  for (let x = -((cx) % 16); x < VW; x += 16) { const i = Math.floor((x + cx) / 16); ctx.drawImage(Tl.top[((i % 3) + 3) % 3], Math.round(x), gy); for (let y = gy + 16; y < VH; y += 16) ctx.drawImage(Tl.fill[((i + y) % 3 + 3) % 3], Math.round(x), y); }
  if (th === 'volcano') { /* Lava-Glimmer */ }
  G0.parts = G0.parts || [];
  drawRobot(150, gy - PH, 1, 'run', T, Math.floor(T * 9) % 4);
  if (Math.random() < .3) { const o = { x: 148, y: gy - 2, vx: -50 - Math.random() * 30, vy: -10 - Math.random() * 30, life: .4, max: .4, c: Math.random() < .5 ? '#FF7A1A' : '#FFE066', s: 1, g: 60 }; G0.parts.push(o); }
  for (let i = G0.parts.length - 1; i >= 0; i--) { const q = G0.parts[i]; q.life -= dt; if (q.life <= 0) { G0.parts.splice(i, 1); continue; } q.vy += q.g * dt; q.x += q.vx * dt; q.y += q.vy * dt; ctx.globalAlpha = q.life / q.max; R(ctx, q.c, Math.round(q.x), Math.round(q.y), 1, 1); } ctx.globalAlpha = 1;
}
const G0 = { parts: [] };

/* ---------------- Menüs / DOM ---------------- */
const SCREENS = ['sc-title', 'sc-select', 'sc-pause', 'sc-result', 'sc-over'];
function showScreen(id) { for (const s of SCREENS) $(s).classList.toggle('on', s === id); }
function hudLives() {
  const el = $('lives'); el.innerHTML = '';
  for (let k = 0; k < 3; k++) { const im = new Image(); im.src = ICON.head; if (k >= G.lives) im.className = 'off'; el.appendChild(im); }
}
function toMenu(sel) {
  scene = 'menu'; paused = false; document.body.classList.remove('ingame'); $('hint').style.display = 'none';
  showScreen(sel ? 'sc-select' : 'sc-title'); if (sel) renderSelect(); layout(); playMusic(0);
}
function renderSelect() {
  const w = $('worlds'); w.innerHTML = '';
  WORLDS.forEach((W, wi) => {
    const d = document.createElement('div'); d.className = 'world'; d.style.setProperty('--wc', W.col);
    d.innerHTML = '<h3>WELT ' + (wi + 1) + '</h3><div class="wn">' + W.name.toUpperCase() + '</div>';
    for (let k = 0; k < 4; k++) {
      const i = wi * 4 + k, s = save.levels[i], b = document.createElement('button'); b.className = 'lv'; b.disabled = !unlocked(i);
      const stars = [0, 1, 2].map(n => '<img src="' + (s && n < s.stars ? ICON.star : ICON.starOff) + '" alt="">').join('');
      b.innerHTML = '<span class="no">' + lvLabel(i) + '</span><span class="mid"><span class="nm">' + LEVELS[i].name + '</span><span class="st">' + stars + '</span></span>' +
        '<span class="inf">' + (unlocked(i) ? (s ? s.time.toFixed(1) + ' s<br>' + GI + ' ' + s.gears + '/' + LEVELS[i].gearTotal : '—<br>' + GI + ' 0/' + LEVELS[i].gearTotal) : 'GESPERRT') + '</span>';
      b.onclick = () => { SFX.click(); actx(); startLevel(i); };
      d.appendChild(b);
    }
    w.appendChild(d);
  });
}
function setPause(v) {
  if (scene !== 'game' || !G || G.st === 'win' || G.st === 'over') return;
  paused = v; showScreen(v ? 'sc-pause' : null); $('pSound').textContent = 'TON: ' + (save.mute ? 'AUS' : 'AN');
  if (v) { for (const k in tc) tc[k] = 0; document.querySelectorAll('#touch button').forEach(b => b.classList.remove('on')); }
}
function soundLabel() { const t = 'TON: ' + (save.mute ? 'AUS' : 'AN'); $('bSound').textContent = t; $('pSound').textContent = t; }
function toggleSound() { save.mute = !save.mute; persist(); soundLabel(); if (!save.mute) { actx(); SFX.click(); } }

$('bPlay').onclick = () => { actx(); SFX.click(); let i = 0; while (i < nLevels && save.levels[i]) i++; if (i >= nLevels) { toMenu(true); } else startLevel(i); };
$('bSelect').onclick = () => { actx(); SFX.click(); showScreen('sc-select'); renderSelect(); };
$('bBack').onclick = () => { SFX.click(); toMenu(false); };
$('bSound').onclick = toggleSound; $('pSound').onclick = toggleSound;
let resetArm = 0;
$('bReset').onclick = () => {
  const b = $('bReset');
  if (!resetArm) { resetArm = 1; b.textContent = 'SICHER? NOCHMAL KLICKEN'; setTimeout(() => { resetArm = 0; b.textContent = 'Fortschritt löschen'; }, 3500); }
  else { save.levels = {}; persist(); resetArm = 0; b.textContent = 'Gelöscht!'; setTimeout(() => b.textContent = 'Fortschritt löschen', 1500); }
};
$('btnPause').onclick = () => setPause(true);
$('pResume').onclick = () => setPause(false);
$('pRestart').onclick = () => startLevel(G.i);
$('pMenu').onclick = () => toMenu(true);
$('rNext').onclick = () => startLevel(G.i + 1);
$('rAgain').onclick = () => startLevel(G.i);
$('rMenu').onclick = () => toMenu(true);
$('oAgain').onclick = () => startLevel(G.i);
$('oMenu').onclick = () => toMenu(true);
soundLabel();

/* ---------------- Eingabe ---------------- */
const KEYMAP = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowUp: 'j', KeyW: 'j', Space: 'j' };
addEventListener('keydown', e => {
  const k = KEYMAP[e.code];
  if (e.code === 'Escape' || e.code === 'KeyP') { if (scene === 'game') { e.preventDefault(); if (!e.repeat) setPause(!paused); } return; }
  if (e.code === 'KeyM' && !e.repeat) { toggleSound(); return; }
  if (!k) return;
  if (scene === 'game' && !paused) { e.preventDefault(); if (!kb[k]) { if (k === 'j') jbuf = .12; } kb[k] = 1; }
  else if (e.code.startsWith('Arrow') || e.code === 'Space') { if (!(e.target && e.target.tagName === 'BUTTON')) e.preventDefault(); }
});
addEventListener('keyup', e => { const k = KEYMAP[e.code]; if (k) kb[k] = 0; });
addEventListener('blur', () => { kb.l = kb.r = kb.j = 0; tc.l = tc.r = tc.j = 0; if (scene === 'game' && G && G.st === 'play') setPause(true); });
document.addEventListener('visibilitychange', () => { if (document.hidden && scene === 'game' && G && G.st === 'play') setPause(true); });

document.querySelectorAll('#touch button').forEach(b => {
  const k = b.dataset.k;
  const down = e => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch (_) {} if (!tc[k] && k === 'j') jbuf = .12; tc[k] = 1; b.classList.add('on'); actx(); };
  const up = e => { e.preventDefault(); tc[k] = 0; b.classList.remove('on'); };
  b.addEventListener('pointerdown', down); b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up);
  b.addEventListener('contextmenu', e => e.preventDefault());
});
if (matchMedia('(pointer:coarse)').matches || 'ontouchstart' in window) document.body.classList.add('touch');
addEventListener('touchstart', () => { document.body.classList.add('touch'); layout(); }, { once: true, passive: true });

/* ---------------- Layout & Hauptschleife ---------------- */
function layout() {
  const touch = document.body.classList.contains('touch') && document.body.classList.contains('ingame');
  const portrait = innerHeight > innerWidth, availH = innerHeight - (touch && portrait ? 180 : 0);
  const dpr = window.devicePixelRatio || 1;
  let s = Math.min(innerWidth / VW, availH / VH); s = Math.max(.5, Math.floor(s * dpr) / dpr);
  const w = Math.round(VW * s), h = Math.round(VH * s), st = $('stage');
  st.style.width = w + 'px'; st.style.height = h + 'px';
  st.style.left = Math.round((innerWidth - w) / 2) + 'px'; st.style.top = Math.round(Math.max(0, (availH - h) / 2)) + 'px';
  document.documentElement.style.setProperty('--u', s.toFixed(2));
}
addEventListener('resize', layout); addEventListener('orientationchange', () => setTimeout(layout, 100));
layout();

let last = performance.now(), acc = 0;
function frame(now) {
  let dt = Math.min(.1, (now - last) / 1000); last = now; acc += dt;
  let n = 0;
  while (acc >= 1 / 60 && n++ < 6) { acc -= 1 / 60; T += 1 / 60; if (scene === 'game') updateGame(1 / 60); }
  if (scene === 'game') drawGame(); else drawMenu(dt);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

window.__f = { pressJump: () => { jbuf = .12; }, startLevel, get G() { return G; }, cam, LEVELS, inp: kb, win: () => win(), save: () => save, step: dt => { T += dt; updateGame(dt); } };
})();
