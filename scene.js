// The landscape: sky, hills, the forest you have grown, and the tree growing now.
import { paintTree, leafColors, rng } from './trees.js';

const TAU = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;

const PHASES = {
  dawn: {
    sky: ['#a7b8dc', '#d3bfd4', '#f6c6ae', '#fde6bd'], disc: ['#fffaf0', '#ffe2b0'], glow: '255,226,178',
    ridges: ['#c9afc0', '#a995ad', '#84859a'], ground: ['#a2a98a', '#4d6b50'], fog: '236,203,193', mist: 0.5,
    tint: '110,70,110,0.14', light: '255,205,150', arc: '#ffffff', stars: 0,
  },
  day: {
    sky: ['#7fc0d8', '#a9d8da', '#d8ecd8', '#f6f3d3'], disc: ['#ffffff', '#fff6cf'], glow: '255,250,214',
    ridges: ['#a9cdc9', '#86b5ab', '#649a86'], ground: ['#a8c67c', '#437a48'], fog: '214,233,218', mist: 0.42,
    tint: '20,70,60,0.04', light: '255,246,190', arc: '#ffffff', stars: 0,
  },
  dusk: {
    sky: ['#2a2352', '#75386f', '#dd625c', '#ffba6b'], disc: ['#fff0bd', '#ffc56e'], glow: '255,170,96',
    ridges: ['#a24d68', '#6d3a62', '#452f55'], ground: ['#7d5260', '#23302f'], fog: '226,112,98', mist: 0.34,
    tint: '48,18,66,0.32', light: '255,164,92', arc: '#ffe9b8', stars: 0.35,
  },
  night: {
    sky: ['#070c22', '#0e2143', '#1d4562', '#478089'], disc: ['#f8fbef', '#d5e6dc'], glow: '176,222,216',
    ridges: ['#2b5a6c', '#1d4457', '#133142'], ground: ['#28565a', '#0a1f24'], fog: '78,136,146', mist: 0.32,
    tint: '7,24,52,0.5', light: '190,232,226', arc: '#f2f8e6', stars: 1,
  },
};

export function phaseNow(setting, date = new Date()) {
  if (setting !== 'auto') return setting;
  const h = date.getHours();
  return h >= 5 && h < 8 ? 'dawn' : h >= 8 && h < 17 ? 'day' : h >= 17 && h < 20 ? 'dusk' : 'night';
}

// Where each tree stands: [sideways -1..1, nearness 0..1]. The first few are placed
// by hand so a young forest already looks composed; the rest fill in evenly.
const FIRST = [[0.22, 0.52], [-0.3, 0.42], [0.5, 0.3], [-0.55, 0.64], [0.62, 0.74], [-0.14, 0.2], [0.16, 0.12], [-0.8, 0.3], [0.84, 0.46], [-0.4, 0.1]];
function slot(i) {
  if (i < FIRST.length) return FIRST[i];
  const u = (0.5 + i * 0.7548776662) % 1, v = (0.5 + i * 0.5698402909) % 1;
  // Once the meadow has filled a little, every third tree goes up on the far hills.
  if (i > 30 && i % 3 === 0) return [u * 2 - 1, -v];
  return [u * 2 - 1, Math.pow(v, i > 60 ? 3 : 2.1)];
}

const MIST = [0.02, 0.15, 0.3, 0.5]; // depths at which mist drifts between the trees
const MAX_DRAWN = 600; // beyond this the hills are already full

export class Scene {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.phase = 'day';
    this.trees = [];
    this.sapling = null;
    this.growth = 0;
    this.shown = 0; // growth currently on screen, eases towards this.growth
    this.running = false;
    this.particles = [];
    this.still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.last = 0;
    new ResizeObserver(() => this.resize()).observe(canvas);
    this.resize();
    const loop = (t) => { requestAnimationFrame(loop); if (t - this.last > 30) this.frame(t); };
    requestAnimationFrame(loop);
  }

  resize() {
    const r = this.canvas.getBoundingClientRect();
    if (!r.width || !r.height) return;
    this.dpr = Math.min(2, devicePixelRatio || 1);
    this.W = r.width; this.H = r.height;
    this.canvas.width = Math.round(r.width * this.dpr);
    this.canvas.height = Math.round(r.height * this.dpr);
    this.rebuild();
  }

  setPhase(p) { if (p !== this.phase) { this.phase = p; if (this.W) this.rebuild(); } }

  set({ trees, sapling, growth, running }) {
    if (trees !== this.trees) { this.trees = trees; this.place(); }
    if (this.sapling?.seed !== sapling.seed) { this.sapling = sapling; this.live = null; this.shown = 0; }
    this.growth = growth;
    this.running = running;
  }

  rebuild() {
    this.masters = new Map();
    this.sprites = new Map();
    this.live = null;
    this.paintBackdrop();
    this.place();
    this.seedParticles();
  }

  place() {
    if (!this.W) return;
    const { W, H } = this;
    const start = Math.max(0, this.trees.length - MAX_DRAWN);
    this.placed = this.trees.slice(start).map((t, n) => {
      const i = (start + n) % MAX_DRAWN;
      const [u, near] = slot(i);
      const clear = near > 0.24 ? (0.3 + 0.24 * near) * Math.min(W / 2, H * 0.62) : 0;
      const x = W / 2 + Math.sign(u) * (clear + Math.abs(u) * (W * 0.53 - clear));
      const hill = near < 0;
      const y = hill ? lerp(this.groundAt(x, 0), this.ridgeAt(2, x) + H * 0.006, -near) : this.groundAt(x, near);
      const h = H * (hill ? lerp(0.09, 0.055, -near) : lerp(0.1, 0.43, Math.pow(near, 1.15)));
      const size = i < FIRST.length ? 1 : 0.7 + ((i * 0.618034) % 1) * 0.32; // uneven treetops
      return { tree: t, x, near, y, h: h * size, flip: t.seed & 4 ? -1 : 1, ph: (t.seed % 628) / 100 };
    }).sort((a, b) => a.near - b.near);
    this.bakeRows();
  }

  // Only the nearest trees sway. The rest are painted once into one layer per row.
  bakeRows() {
    const swaying = this.placed.slice(-40).filter((p) => p.near >= 0.4);
    const fixed = this.placed.slice(0, this.placed.length - swaying.length);
    this.swaying = swaying;
    this.rows = MIST.map((near, i) => {
      const from = i ? MIST[i - 1] : -Infinity;
      const group = fixed.filter((p) => p.near > from && p.near <= near);
      return { near, layer: group.length ? this.bake(group) : null };
    });
    const rest = fixed.filter((p) => p.near > MIST.at(-1));
    this.rows.push({ near: null, layer: rest.length ? this.bake(rest) : null });
  }

  bake(group) {
    return this.layer((x) => {
      for (const p of group) {
        this.shadow(x, p.x, p.y, p.h, 0.12 + Math.max(0, p.near) * 0.14);
        this.drawTree(x, this.sprite(p.tree, Math.max(0, p.near)).layers, p.x, p.y, p.h, p.flip, 0, null);
      }
    });
  }

  ridgeAt(i, px) {
    const { W, H } = this, base = H * (0.6 + i * 0.032), amp = H * (0.055 - i * 0.012);
    const u = (px - W / 2) / H + i * 7.3, d = (px - W / 2) / (H * 0.7), away = (d * d) / (1 + d * d);
    const n = Math.sin(u * 2.1) * 0.5 + Math.sin(u * 4.7 + 1) * 0.28 + Math.sin(u * 11.3 + 2) * 0.09;
    return base - n * amp - away * amp * (2 - i * 0.5);
  }

  groundAt(x, near) {
    const { W, H } = this;
    return H * lerp(0.685, 0.955, near) + Math.sin(x / W * 5 + near * 4) * H * 0.012 * (1 - near * 0.5);
  }

  layer(draw) {
    const c = document.createElement('canvas');
    c.width = this.canvas.width; c.height = this.canvas.height;
    const x = c.getContext('2d');
    x.scale(this.dpr, this.dpr);
    draw(x);
    return c;
  }

  paintBackdrop() {
    const { W, H } = this, P = PHASES[this.phase], r = rng(42);
    const cx = W / 2, small = H < 420, cy = H * (small ? 0.65 : 0.63), R = H * (small ? 0.23 : 0.265); // leave room for the popup's buttons
    this.disc = { cx, cy, R };
    this.stars = [];
    this.backdrop = this.layer((x) => {
      const sky = x.createLinearGradient(0, 0, 0, H * 0.74);
      P.sky.forEach((c, i) => sky.addColorStop([0, 0.36, 0.74, 1][i], c));
      x.fillStyle = sky; x.fillRect(0, 0, W, H);
      for (let i = 0; i < W * H * 0.00045 * P.stars; i++) {
        const s = { x: r() * W, y: Math.pow(r(), 1.4) * H * 0.55, r: 0.4 + r() * 0.9, a: (0.3 + r() * 0.7) * Math.min(1, P.stars + 0.2), ph: r() * TAU };
        if (Math.hypot(s.x - cx, s.y - cy) < R * 1.15) continue;
        if (i % 7 === 0) { this.stars.push(s); continue; }
        x.fillStyle = `rgba(255,255,255,${s.a * 0.8})`;
        x.beginPath(); x.arc(s.x, s.y, s.r, 0, TAU); x.fill();
      }
      // Halo and disc behind the growing tree
      const halo = x.createRadialGradient(cx, cy, R * 0.8, cx, cy, R * 2.7);
      halo.addColorStop(0, `rgba(${P.glow},0.6)`); halo.addColorStop(0.35, `rgba(${P.glow},0.2)`); halo.addColorStop(1, `rgba(${P.glow},0)`);
      x.fillStyle = halo; x.fillRect(0, 0, W, H);
      const d = x.createLinearGradient(0, cy - R, 0, cy + R * 0.4);
      d.addColorStop(0, P.disc[0]); d.addColorStop(1, P.disc[1]);
      x.fillStyle = d; x.beginPath(); x.arc(cx, cy, R, 0, TAU); x.fill();
      if (this.phase === 'night') {
        x.fillStyle = 'rgba(120,160,160,0.13)';
        for (const [a, b, q] of [[-0.35, -0.5, 0.2], [0.3, -0.25, 0.27], [-0.1, -0.05, 0.14], [0.5, -0.6, 0.1], [-0.62, -0.1, 0.12]]) {
          x.beginPath(); x.arc(cx + a * R, cy + b * R, q * R, 0, TAU); x.fill();
        }
      }
      // Ridges
      P.ridges.forEach((c, i) => {
        const base = H * (0.6 + i * 0.032), amp = H * (0.055 - i * 0.012);
        const g = x.createLinearGradient(0, base - amp, 0, H * 0.76);
        g.addColorStop(0, c); g.addColorStop(1, `rgb(${P.fog})`);
        x.fillStyle = g; x.beginPath(); x.moveTo(0, H);
        for (let px = 0; px <= W + 4; px += 4) x.lineTo(px, this.ridgeAt(i, px));
        x.lineTo(W, H); x.fill();
      });
      // Meadow
      const g = x.createLinearGradient(0, H * 0.68, 0, H);
      g.addColorStop(0, P.ground[0]); g.addColorStop(1, P.ground[1]);
      x.fillStyle = g; x.beginPath(); x.moveTo(0, H);
      for (let px = 0; px <= W + 6; px += 6) x.lineTo(px, this.groundAt(px, 0) - H * 0.008);
      x.lineTo(W, H); x.fill();
      const pool = x.createRadialGradient(cx, H * 0.7, 0, cx, H * 0.7, H * 0.5);
      pool.addColorStop(0, `rgba(${P.light},0.42)`); pool.addColorStop(1, `rgba(${P.light},0)`);
      x.save(); x.clip(); x.fillStyle = pool; x.fillRect(0, 0, W, H);
      // Grass strokes, larger towards the viewer
      x.lineCap = 'round';
      for (let i = 0; i < W * 3.2; i++) {
        const n = Math.pow(r(), 0.8), px = r() * W, py = this.groundAt(px, n * 1.15), l = H * lerp(0.004, 0.022, n);
        x.strokeStyle = r() < 0.5 ? `rgba(${P.light},${0.05 + r() * 0.16})` : `rgba(5,35,30,${0.04 + r() * 0.13})`;
        x.lineWidth = lerp(0.5, 1.3, n);
        x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(px, py - l * 0.6, px + (r() - 0.5) * l, py - l); x.stroke();
      }
      x.restore();
    });
    const blades = [];
    for (let i = 0; i < W / 3.4; i++) blades.push({ x: r() * W, h: H * (0.02 + r() * 0.045), w: 1 + r() * 1.6, lean: (r() - 0.5) * 10, ph: r() * 2 });
    this.blades = blades;
    // One soft strip of mist, reused at several depths
    const m = document.createElement('canvas'); m.width = 512; m.height = 96;
    const mx = m.getContext('2d');
    for (let i = 0; i < 26; i++) {
      const px = r() * 512, py = 38 + r() * 26, q = 26 + r() * 22;
      for (const o of [-512, 0, 512]) {
        mx.save(); mx.translate(px + o, py); mx.scale(3, 0.85);
        const f = mx.createRadialGradient(0, 0, 0, 0, 0, q);
        f.addColorStop(0, `rgba(${P.fog},0.2)`); f.addColorStop(1, `rgba(${P.fog},0)`);
        mx.fillStyle = f; mx.beginPath(); mx.arc(0, 0, q, 0, TAU); mx.fill(); mx.restore();
      }
    }
    this.mist = m;
  }

  // Colour a tree layer for the time of day and its distance.
  tone(c, w, h, near) {
    const P = PHASES[this.phase], x = c.getContext('2d');
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.globalCompositeOperation = 'source-atop';
    x.fillStyle = `rgba(${P.tint})`; x.fillRect(0, 0, w, h);
    const g = x.createLinearGradient(0, h * 0.1, 0, h);
    g.addColorStop(0, `rgba(${P.light},0.24)`); g.addColorStop(0.6, `rgba(${P.light},0)`);
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    const f = (1 - near) * 0.62;
    if (f > 0.02) { x.fillStyle = `rgba(${P.fog},${f})`; x.fillRect(0, 0, w, h); }
    x.globalCompositeOperation = 'source-over';
    return c;
  }

  sprite(tree, near) {
    const band = Math.round(near * 5);
    const id = tree.species + (tree.seed % 3);
    const key = id + band;
    if (this.sprites.has(key)) return this.sprites.get(key);
    if (!this.masters.has(id)) this.masters.set(id, paintTree(tree.species, tree.seed, 1, Math.min(520, this.H * 0.43 * this.dpr)));
    const m = this.masters.get(id);
    const k = Math.min(1, lerp(0.1, 0.43, Math.pow(Math.min(1, (band + 0.5) / 5), 1.15)) / 0.43);
    const w = Math.ceil(m.w * k), h = Math.ceil(m.h * k);
    const copy = (...src) => {
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const x = c.getContext('2d'); x.imageSmoothingQuality = 'high';
      src.forEach((s) => x.drawImage(s, 0, 0, w, h));
      return this.tone(c, w, h, band / 5);
    };
    const s = { layers: band >= 3 ? [copy(m.wood), copy(m.front)] : [copy(m.wood, m.front)] };
    this.sprites.set(key, s);
    return s;
  }

  // t === null draws the tree standing still.
  drawTree(c, layers, x, y, h, flip, ph, t) {
    const w = h * 1.7, H = h * 1.2;
    layers.forEach((l, i) => {
      const sway = this.still || t === null ? 0 : (Math.sin(t * 0.0009 + ph + i * 0.5) + Math.sin(t * 0.0023 + ph * 2) * 0.35) * (0.006 + i * 0.006);
      c.save(); c.translate(x, y); c.transform(flip, 0, sway, 1, 0, 0);
      c.drawImage(l, -w / 2, -H + h * 0.04, w, H);
      c.restore();
    });
  }

  shadow(c, x, y, h, a) {
    const w = h * 0.42;
    c.save(); c.translate(x, y + h * 0.008); c.scale(1, 0.13);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, w);
    g.addColorStop(0, `rgba(4,26,28,${Math.min(1, a * 2.2)})`); g.addColorStop(0.5, `rgba(4,26,28,${a})`); g.addColorStop(1, 'rgba(4,26,28,0)');
    c.fillStyle = g; c.beginPath(); c.arc(0, 0, w, 0, TAU); c.fill(); c.restore();
  }

  seedParticles() {
    const bugs = this.phase === 'night' || this.phase === 'dusk';
    this.motes = Array.from({ length: Math.round(Math.min(70, this.W / 14)) }, () => ({
      x: Math.random() * this.W, y: this.H * (0.5 + Math.random() * 0.48), ph: Math.random() * TAU, sp: 0.4 + Math.random(), r: bugs ? 1 + Math.random() * 1.3 : 0.6 + Math.random(),
    }));
    const P = PHASES[this.phase];
    const g = document.createElement('canvas'); g.width = g.height = 32;
    const x = g.getContext('2d'), f = x.createRadialGradient(16, 16, 0, 16, 16, 16);
    const col = bugs ? '246,240,140' : P.light;
    f.addColorStop(0, 'rgba(255,255,240,1)'); f.addColorStop(0.18, `rgba(${col},0.85)`); f.addColorStop(1, `rgba(${col},0)`);
    x.fillStyle = f; x.fillRect(0, 0, 32, 32);
    this.moteSprite = g; this.bugs = bugs;
  }

  leaf(x, y, species, burst) {
    const cs = leafColors(species), a = Math.random() * TAU, v = burst ? 40 + Math.random() * 150 : 0;
    this.particles.push({ x, y, vx: Math.cos(a) * v + 8, vy: Math.sin(a) * v - (burst ? 50 : 0), rot: a, vr: (Math.random() - 0.5) * 5, r: 2 + Math.random() * 2.6, c: cs[1 + Math.floor(Math.random() * 4)], ph: a, life: 0, max: 5 + Math.random() * 4 });
  }

  celebrate(species) {
    if (this.still) return;
    for (let i = 0; i < 130; i++) this.leaf(this.W / 2 + (Math.random() - 0.5) * this.H * 0.3, this.H * (0.5 + Math.random() * 0.22), species, true);
    this.flash = 1;
  }

  treeAt(x, y) {
    for (let i = (this.placed?.length || 0) - 1; i >= 0; i--) {
      const p = this.placed[i];
      if (Math.abs(x - p.x) < p.h * 0.26 && y < p.y && y > p.y - p.h * 0.95) return p;
    }
    return null;
  }

  frame(t) {
    const dt = Math.min(0.1, (t - this.last) / 1000);
    this.last = t;
    if (!this.W || !this.sapling) return;
    const { ctx: c, W, H, disc } = this, P = PHASES[this.phase];
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(this.backdrop, 0, 0);
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    for (const s of this.stars) {
      c.globalAlpha = s.a * (this.still ? 0.8 : 0.55 + 0.45 * Math.sin(t * 0.0016 + s.ph));
      c.fillStyle = '#fff'; c.beginPath(); c.arc(s.x, s.y, s.r * 1.4, 0, TAU); c.fill();
    }
    c.globalAlpha = 1;

    // Progress arc: travels from horizon to horizon over the disc
    this.shown = this.still ? this.growth : this.shown + (this.growth - this.shown) * Math.min(1, dt * 2.2);
    const AR = disc.R * 1.1, a0 = Math.PI * 1.02, a1 = Math.PI * 1.98, a = lerp(a0, a1, this.shown);
    c.lineCap = 'round'; c.strokeStyle = P.arc;
    c.globalAlpha = 0.35; c.lineWidth = 1.5; c.beginPath(); c.arc(disc.cx, disc.cy, AR, a0, a1); c.stroke();
    c.globalAlpha = 1; c.lineWidth = Math.max(3, H * 0.006); c.beginPath(); c.arc(disc.cx, disc.cy, AR, a0, a); c.stroke();
    const hx = disc.cx + Math.cos(a) * AR, hy = disc.cy + Math.sin(a) * AR, q = H * (this.running && !this.still ? 0.034 + Math.sin(t * 0.003) * 0.006 : 0.028);
    c.drawImage(this.moteSprite, hx - q, hy - q, q * 2, q * 2);

    // Forest, far to near, with mist drifting between the rows
    const drift = this.still ? 0 : t * 0.006;
    const mist = (near, i) => {
      const h = H * lerp(0.07, 0.16, near), w = Math.max(W, h * 7), o = (drift * (0.5 + near) + i * 190) % w;
      c.globalAlpha = P.mist * (1.15 - near) * 1.5;
      const y = H * lerp(0.685, 0.955, near) - h * 0.62;
      c.drawImage(this.mist, o, y, w, h); c.drawImage(this.mist, o - w, y, w, h);
      c.globalAlpha = 1;
    };
    this.rows.forEach((row, i) => {
      if (row.layer) c.drawImage(row.layer, 0, 0, W, H);
      if (row.near !== null) mist(row.near, i);
    });
    for (const p of this.swaying) {
      this.shadow(c, p.x, p.y, p.h, 0.12 + p.near * 0.14);
      this.drawTree(c, this.sprite(p.tree, p.near).layers, p.x, p.y, p.h, p.flip, p.ph, t);
    }

    // The tree growing now. Repainted only when it has visibly changed.
    const tx = W / 2, ty = H * 0.925, th = H * 0.5;
    const step = Math.round(this.shown * 500) / 500;
    if (!this.live || this.live.step !== step) {
      const s = paintTree(this.sapling.species, this.sapling.seed, step, Math.min(900, th * this.dpr));
      this.live = { step, layers: [this.tone(s.wood, s.w, s.h, 1), this.tone(s.front, s.w, s.h, 1)] };
    }
    this.shadow(c, tx, ty, th * (0.15 + 0.85 * this.shown), 0.26);
    this.drawTree(c, this.live.layers, tx, ty, th, this.sapling.seed & 4 ? -1 : 1, 1, t);

    if (!this.still) {
      if (this.running && this.shown > 0.25 && this.particles.length < 40 && Math.random() < dt * 0.9)
        this.leaf(tx + (Math.random() - 0.5) * th * 0.6 * this.shown, ty - th * this.shown * (0.45 + Math.random() * 0.4), this.sapling.species);
      this.particles = this.particles.filter((p) => (p.life += dt) < p.max && p.y < H);
      for (const p of this.particles) {
        p.vx += (Math.sin(t * 0.002 + p.ph) * 26 + 6 - p.vx) * dt * 1.6;
        p.vy += (26 - p.vy) * dt * 1.6;
        p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
        c.globalAlpha = Math.min(1, (p.max - p.life) * 0.8);
        c.fillStyle = p.c; c.beginPath(); c.ellipse(p.x, p.y, p.r * 1.5, p.r * (0.3 + 0.7 * Math.abs(Math.cos(t * 0.003 + p.ph))), p.rot, 0, TAU); c.fill();
      }
    }
    // Fireflies after sunset, pollen in daylight
    for (const m of this.motes) {
      const T = this.still ? 0 : t * 0.0004 * m.sp;
      const x = m.x + Math.sin(T * 1.7 + m.ph) * 34, y = m.y + Math.cos(T * 2.3 + m.ph * 2) * 18;
      const s = m.r * (this.bugs ? 6 : 3.2);
      c.globalAlpha = Math.max(0, Math.sin(T * 5 + m.ph)) * (this.bugs ? 0.95 : 0.5);
      c.drawImage(this.moteSprite, x - s, y - s, s * 2, s * 2);
    }
    c.globalAlpha = 1;
    // Foreground grass
    c.fillStyle = P.ground[1];
    c.beginPath();
    for (const b of this.blades) {
      const tip = b.x + b.lean + (this.still ? 0 : Math.sin(t * 0.0013 + b.x * 0.012 + b.ph) * 4);
      c.moveTo(b.x - b.w, H + 1); c.quadraticCurveTo(b.x, H - b.h * 0.5, tip, H - b.h); c.quadraticCurveTo(b.x + b.w, H - b.h * 0.4, b.x + b.w, H + 1);
    }
    c.fill();
    if (this.flash > 0.01) {
      this.flash *= Math.exp(-dt * 1.8);
      const g = c.createRadialGradient(tx, H * 0.6, 0, tx, H * 0.6, H * 0.8);
      g.addColorStop(0, `rgba(${P.light},${this.flash * 0.75})`); g.addColorStop(1, `rgba(${P.light},0)`);
      c.fillStyle = g; c.fillRect(0, 0, W, H);
    }
  }
}
