// Procedural trees. A model is built once from a seed; layout() then poses it at
// any growth from 0 (sprout) to 1 (full tree), so growth is continuous.
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const ease = (t) => t * t * (3 - 2 * t);
const TAU = Math.PI * 2;

const KIND = {
  oak:    { h: 0.94, depth: 5, len: 62, ratio: 0.8,  spread: 0.54, w: 17, up: 0.16,  r: 25, dab: 4.6, bark: ['#3b2a22', '#7d5f49'],
            leaf: ['#16392b', '#23573a', '#3b7a42', '#68a04b', '#a9c965'] },
  birch:  { h: 1.0,  depth: 5, len: 78, ratio: 0.72, spread: 0.42, w: 9,  up: 0.16, r: 19, dab: 3.6, bark: ['#a9a594', '#f4f0e2'],
            leaf: ['#5a5a1e', '#8d8428', '#c2a632', '#e6c84a', '#f8e68a'] },
  cherry: { h: 0.82, depth: 5, len: 50, ratio: 0.83, spread: 0.62, w: 14, up: 0.17, r: 24, dab: 4.0, bark: ['#38222a', '#7a525a'],
            leaf: ['#8c3a5e', '#c25c84', '#e68aa8', '#f7b7c9', '#ffe3e8'] },
  maple:  { h: 0.92, depth: 5, len: 60, ratio: 0.79, spread: 0.48, w: 14, up: 0.17, r: 23, dab: 4.6, bark: ['#33241f', '#725344'],
            leaf: ['#6b1e1c', '#a8321f', '#d95a26', '#f08a35', '#ffc061'] },
  willow: { h: 0.88, depth: 4, len: 62, ratio: 0.76, spread: 0.66, w: 16, up: 0.1,  r: 17, dab: 3.4, bark: ['#39322a', '#7c6d58'],
            leaf: ['#2a4a2c', '#4a7038', '#769a48', '#a5c062', '#d3e08f'] },
  pine:   { h: 1.08, bark: ['#33241d', '#6d4e3b'],
            leaf: ['#0e2f2c', '#17483d', '#25644c', '#3f845a', '#7cb079'] },
};

const models = new Map();
export function treeModel(species, seed) {
  const variant = seed % 3;
  const key = species + variant;
  if (models.has(key)) return models.get(key);
  const k = KIND[species];
  const r = rng(variant * 7919 + species.length * 104729 + species.charCodeAt(0) * 31 + 5);
  const model = species === 'pine' ? { k, species, pine: pineParts(r) } : { k, species, root: limb(k, r, 0, k.len, k.w, 0) };
  model.scale = 1;
  const full = layout(model, 1);
  let top = 1;
  for (const d of full.dabs) top = Math.max(top, -d.y);
  model.scale = 300 / top;
  models.set(key, model);
  return model;
}

function limb(k, r, depth, len, w, angle) {
  const n = { depth, len: len * (0.85 + r() * 0.3), w, angle, bend: (r() - 0.5) * 0.35, kids: [], dabs: [], strands: [] };
  const last = depth === k.depth;
  const inner = depth === k.depth - 1;
  const count = last ? 52 : inner ? 44 : 14;
  const R = k.r * (last ? 1 : inner ? 0.95 : 0.6);
  for (let i = 0; i < count; i++) {
    const a = r() * TAU, q = Math.sqrt(r()) * R;
    n.dabs.push({ x: Math.cos(a) * q * 1.15, y: Math.sin(a) * q * 0.85, r: k.dab * 0.78 * (0.6 + r() * 0.75), rot: r() * TAU, j: r(), light: -Math.sin(a) * q / R });
  }
  if (last && k === KIND.willow) {
    for (let i = 0; i < 4; i++) n.strands.push({ x: (r() - 0.5) * 26, len: 50 + r() * 80, j: r(), curve: (r() - 0.5) * 14 });
  }
  if (!last) {
    const c = depth === 0 ? 3 : r() < 0.35 ? 3 : 2;
    for (let i = 0; i < c; i++) {
      const side = c === 1 ? 0 : (i / (c - 1)) * 2 - 1;
      const a = side * k.spread * (0.75 + r() * 0.5) + (r() - 0.5) * 0.25;
      const kid = limb(k, r, depth + 1, len * k.ratio * (Math.abs(side) < 0.1 ? 1.08 : 1), w * (c === 3 ? 0.6 : 0.68), a);
      kid.at = depth === 0 ? 0.72 + r() * 0.28 : 0.85 + r() * 0.15;
      n.kids.push(kid);
    }
  }
  return n;
}

function pineParts(r) {
  const tiers = [];
  const N = 15;
  for (let i = 0; i < N; i++) {
    const f = i / (N - 1);
    const half = 80 * Math.pow(1 - f, 0.95) + 1.5;
    const dabs = [];
    const c = Math.round(8 + half * 2.6);
    for (let j = 0; j < c; j++) {
      const u = r() * 2 - 1;
      dabs.push({ u, v: r(), r: (1.6 + r() * 2.4) * (1 - f * 0.45), j: r() });
    }
    tiers.push({ f, half: half * (0.88 + r() * 0.24), droop: 15 + (1 - f) * 15, dabs });
  }
  return tiers;
}

export function layout(m, growth) {
  const g = 0.2 + 0.8 * Math.pow(clamp(growth), 0.85);
  const S = (0.55 + 0.45 * ease(g)) * m.scale;
  const segs = [], dabs = [];
  if (m.pine) {
    const H = 270 * (g - 0.02) / 0.98 * m.scale;
    const wide = (g + 0.08) / 1.08 * m.scale;
    segs.push({ x0: 0, y0: 0, cx: 1, cy: -H / 2, x1: 0, y1: -H * 0.97, w0: 13 * wide, w1: 1.5 * wide, depth: 0 });
    const skip = Math.floor((1 - g) * 12); // young pines have fewer tiers
    const used = m.pine.slice(skip);
    used.forEach((t, i) => {
      const f = used.length > 1 ? i / (used.length - 1) : 1;
      const y = -H * (0.17 + 0.8 * f);
      for (const d of t.dabs) {
        const a = Math.abs(d.u);
        dabs.push({
          x: d.u * t.half * wide, y: y + (a * a * t.droop + (d.v - 0.6) * 15) * wide,
          rx: d.r * 2.1 * wide, ry: d.r * 0.62 * wide, rot: Math.sign(d.u) * (0.35 + a * 0.35),
          s: 0.42 + (0.5 - d.v) * 0.75 + (d.j - 0.5) * 0.3 + a * 0.12, back: false,
        });
      }
    });
    return { segs, dabs };
  }
  const D = m.k.depth;
  const age = (d) => ease(clamp((g - (0.6 * d) / D) / 0.4));
  const walk = (n, x, y, dir) => {
    const a = age(n.depth);
    if (a <= 0.01) return;
    const L = n.len * a * S;
    const mid = dir + n.bend;
    const cx = x + Math.sin(dir - n.bend) * L * 0.5, cy = y - Math.cos(dir - n.bend) * L * 0.5;
    const x1 = cx + Math.sin(mid) * L * 0.5, y1 = cy - Math.cos(mid) * L * 0.5;
    const thick = (0.25 + 0.75 * g) * a * S;
    segs.push({ x0: x, y0: y, cx, cy, x1, y1, w0: n.w * thick, w1: n.w * 0.68 * thick, depth: n.depth });
    // Leaves sit on whichever tips are currently outermost.
    const show = n.kids.length ? a * (1 - age(n.depth + 1) * (n.depth === D - 1 ? 0.1 : 1)) : a;
    if (show > 0.03) {
      for (const d of n.dabs) {
        const q = d.r * S * (0.45 + 0.55 * show) * (g < 0.4 ? 1.7 : 1);
        dabs.push({ x: x1 + d.x * show * S, y: y1 + d.y * show * S, rx: q * 1.25, ry: q * 0.8, rot: d.rot, s: 0.46 + d.light * 0.3 + (d.j - 0.5) * 0.45, back: d.j < 0.4 });
      }
      for (const st of n.strands) {
        const len = Math.min(st.len * show * S, -y1 - 14 * S);
        const c = Math.floor(len / (4.6 * S));
        for (let i = 0; i < c; i++) {
          const f = i / c;
          dabs.push({ x: x1 + (st.x + Math.sin(f * 2.4) * st.curve + (i % 2 ? 1.8 : -1.8)) * S, y: y1 + f * len, rx: 3.9 * S * (1 - f * 0.45), ry: 1.5 * S, rot: 1.35 + (i % 2 ? 0.4 : -0.1), s: 0.72 - f * 0.4 + (st.j - 0.5) * 0.45, back: st.j < 0.4 });
        }
      }
    }
    for (const c of n.kids) {
      const t = c.at, u = 1 - t;
      walk(c, u * u * x + 2 * u * t * cx + t * t * x1, u * u * y + 2 * u * t * cy + t * t * y1, (dir + c.angle) * (1 - m.k.up));
    }
  };
  walk(m.root, 0, 0, 0);
  return { segs, dabs };
}

// Draw a tree of full height `px` into two layers that can sway separately.
export function paintTree(species, seed, growth, px) {
  const m = treeModel(species, seed);
  const { segs, dabs } = layout(m, growth);
  const s = (px * m.k.h) / 300;
  const w = Math.ceil(px * 1.7), h = Math.ceil(px * 1.2);
  const make = () => {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const x = c.getContext('2d');
    x.setTransform(s, 0, 0, s, w / 2, h - px * 0.04);
    return [c, x];
  };
  const [wood, a] = make(), [front, b] = make();
  let lo = 0;
  for (const d of dabs) lo = Math.min(lo, d.y);
  dabs.sort((p, q) => p.s - q.s);
  const dab = (x, d) => {
    const lift = lo < 0 ? (d.y / lo - 0.55) * 0.35 : 0;
    x.fillStyle = m.k.leaf[Math.round(clamp(d.s + lift - (d.back ? 0.25 : 0)) * 4)];
    x.beginPath();
    x.ellipse(d.x, d.y, d.rx, d.ry, d.rot, 0, TAU);
    x.fill();
  };
  for (const d of dabs) if (d.back) dab(a, d);
  a.lineCap = 'round';
  for (const pass of [0, 1]) {
    a.strokeStyle = m.k.bark[pass];
    for (const g of segs) {
      let x = g.x0, y = g.y0;
      for (let i = 1; i <= 8; i++) {
        const t = i / 8, u = 1 - t;
        const nx = u * u * g.x0 + 2 * u * t * g.cx + t * t * g.x1, ny = u * u * g.y0 + 2 * u * t * g.cy + t * t * g.y1;
        let lw = g.w0 + (g.w1 - g.w0) * t;
        if (g.depth === 0) lw *= 1 + 0.55 * Math.pow(1 - t, 4); // root flare
        a.lineWidth = Math.max(0.5, pass ? lw * 0.42 : lw);
        const o = pass ? -lw * 0.2 : 0;
        a.beginPath(); a.moveTo(x + o, y); a.lineTo(nx + o, ny); a.stroke();
        x = nx; y = ny;
      }
    }
  }
  if (species === 'birch') {
    const r = rng(seed % 3);
    a.strokeStyle = '#4a463e';
    for (const g of segs) if (g.depth < 2) for (let i = 0; i < 8; i++) {
      const t = r(), u = 1 - t, o = (r() - 0.6) * g.w0 * 0.5;
      const x = u * u * g.x0 + 2 * u * t * g.cx + t * t * g.x1, y = u * u * g.y0 + 2 * u * t * g.cy + t * t * g.y1;
      a.lineWidth = Math.max(0.4, g.w0 * 0.13);
      a.beginPath(); a.moveTo(x + o, y); a.lineTo(x + o + g.w0 * 0.3, y + 0.5); a.stroke();
    }
  }
  for (const d of dabs) if (!d.back) dab(b, d);
  return { wood, front, w, h, base: h - px * 0.04 };
}

export const leafColors = (species) => KIND[species].leaf;
