// Everything detailed is painted once here, into offscreen canvases.
// Light comes from the upper left throughout.

import { PROPS } from './props-atlas.js';
import { ISLE_BINS, ISLE_SC, ISLE_PAD, ISLE_TOP } from './isles-atlas.js';
import { GRASS_BINS, GRASS_PAD, GRASS_TOP } from './grass-atlas.js';

const TAU = Math.PI * 2;

// Pictures rendered in Blender (see tools/blender). If one fails to load the game
// falls back to the shapes drawn in code below.
const loadImage = (src) => new Promise((done) => {
  const img = new Image();
  img.onload = () => done(img);
  img.onerror = () => done(null);
  img.src = src;
});
let propsImg = null;
let islesImg = null;
let grassImg = null;
export const artReady = Promise.all([loadImage('assets/props.png'), loadImage('assets/isles.png'), loadImage('assets/grass.png')]).then(([a, b, c]) => {
  propsImg = a;
  islesImg = b;
  grassImg = c;
});
function prop(g, name, x, y, w = PROPS[name].gw, h = PROPS[name].gh) {
  const p = PROPS[name];
  g.drawImage(propsImg, p.x, p.y, p.w, p.h, x, y, w, h);
}

// Mix a '#rrggbb' colour toward white so the stone's own shading still reads after the multiply.
function lift(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const m = (v) => Math.round(v + (255 - v) * k);
  return `rgb(${m(n >> 16)},${m((n >> 8) & 255)},${m(n & 255)})`;
}

// One neutral stone render per width bin, tinted once per palette and shared by every isle.
const tinted = new Map();
function stoneFor(bin, base) {
  const key = bin + base[0] + base[1];
  let c = tinted.get(key);
  if (c) return c;
  const b = ISLE_BINS[bin];
  c = make(b.w, b.h);
  const t = c.getContext('2d');
  t.drawImage(islesImg, b.x, b.y, b.w, b.h, 0, 0, b.w, b.h);
  t.globalCompositeOperation = 'multiply';
  const grad = t.createLinearGradient(0, 0, b.w * 0.5, b.h);
  grad.addColorStop(0, lift(base[0], 0.42));
  grad.addColorStop(1, lift(base[1], 0.3));
  t.fillStyle = grad;
  t.fillRect(0, 0, b.w, b.h);
  t.globalCompositeOperation = 'destination-in';
  t.drawImage(islesImg, b.x, b.y, b.w, b.h, 0, 0, b.w, b.h);
  tinted.set(key, c);
  return c;
}

// Same job and same return value as rockBody, using the Blender stone.
function stoneBody(g, r, w, depth, z, base, style = Math.floor(r() * 3)) {
  // Three underside styles (layered rock, torn-up earth, broken shelf); take the nearest width in the chosen one.
  let bin = -1;
  for (let i = 0; i < ISLE_BINS.length; i++) {
    if (ISLE_BINS[i].style !== style) continue;
    if (bin < 0 || Math.abs(Math.log(w / ISLE_BINS[i].wb)) < Math.abs(Math.log(w / ISLE_BINS[bin].wb))) bin = i;
  }
  const b = ISLE_BINS[bin];
  const sx = w / b.wb;
  const sy = depth / b.db;
  const flip = r() < 0.5;
  const prof = flip ? b.profile.slice().reverse() : b.profile;
  const edge = [0, 6];
  for (let i = 1; i < prof.length - 1; i++) edge.push((w * i) / (prof.length - 1), 2 + prof[i] * sy);
  edge.push(w, 6);

  g.save();
  g.beginPath();
  // The picture is already cut out, so only keep it from poking above the grass line.
  g.rect(-ISLE_PAD * sx - 2, 6, b.cw * sx + 4, b.ch * sy + 4);
  g.clip();
  g.save();
  if (flip) { g.translate(w, 0); g.scale(-1, 1); }
  g.drawImage(stoneFor(bin, base), -ISLE_PAD * sx, 2 - ISLE_TOP * sy, b.cw * sx, b.ch * sy);
  g.restore();
  // Soil and the shade the grass cap throws: painted only over the stone, never beside it.
  g.globalCompositeOperation = 'source-atop';
  g.fillStyle = z.soil;
  g.beginPath();
  g.moveTo(-4, 4);
  g.lineTo(w + 4, 4);
  for (let x = w + 4; x >= -4; x -= 12) g.lineTo(x, 12 + r() * 5);
  g.fill();
  const shade = g.createLinearGradient(0, 8, 0, 34);
  shade.addColorStop(0, 'rgba(10,5,20,0.3)');
  shade.addColorStop(1, 'rgba(10,5,20,0)');
  g.fillStyle = shade;
  g.fillRect(-4, 8, w + 8, 26);
  g.globalCompositeOperation = 'source-over';
  g.restore();
  edge.roots = !!b.roots;
  return edge;
}

export const ISLE_PAD_X = 30;
export const ISLE_PAD_TOP = 104;
export const ISLE_PAD_BOTTOM = 80;

export const ZONES = [
  { // Morning Reef: warm limestone, fresh grass.
    sky: ['#3f93d8', '#74bdec', '#bfe2f2', '#fbe7c2'],
    haze: '#9cc9e2',
    rock: ['#a98a6e', '#8c6e59', '#6e5446', '#4c3a34'], soil: '#6b4a34',
    grass: ['#2f7d3a', '#4c9f42', '#76bf4a', '#b4df6a'],
    leaf: ['#2c6b3d', '#43904a', '#6fb556'], flower: ['#fff6d0', '#ffd23f', '#ff8fa3'],
    rim: 'rgba(255,240,200,0.55)',
  },
  { // Sunset Gardens: red sandstone, autumn growth.
    sky: ['#2f2a63', '#7a4384', '#d4607a', '#ffb56b'],
    haze: '#a4587f',
    rock: ['#b0685a', '#8d4e50', '#6a3a46', '#462838'], soil: '#5c3236',
    grass: ['#8a5a26', '#b97f2e', '#dda640', '#ffd573'],
    leaf: ['#9c3f3c', '#cf6a3a', '#f0a04b'], flower: ['#ffe0ec', '#ff6f91', '#c77dff'],
    rim: 'rgba(255,170,120,0.6)',
  },
  { // Storm Crown: cold slate, pale lichen.
    sky: ['#090c22', '#161c45', '#2b3364', '#4d5584'],
    haze: '#343c6c',
    rock: ['#6d6f8f', '#545573', '#3d3d5a', '#262640'], soil: '#33344c',
    grass: ['#2c5566', '#3d7686', '#5c9ea8', '#a6dbe0'],
    leaf: ['#274452', '#356273', '#4f8794'], flower: ['#d9f6ff', '#9fd8ff', '#c9c2ff'],
    rim: 'rgba(170,210,255,0.45)',
  },
];

export function make(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
}

export function rng(seed) {
  let s = seed % 2147483646 || 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

// A canvas of w x h world units at k pixels per unit.
function paint(w, h, k, draw) {
  const c = make(w * k, h * k);
  const g = c.getContext('2d');
  g.scale(k, k);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  draw(g);
  return { c, w, h };
}

function poly(g, pts, fill) {
  g.fillStyle = fill;
  g.beginPath();
  g.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
  g.closePath();
  g.fill();
}

export function round(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

// A soft ball lit from above left.
function puff(g, x, y, r, light, dark) {
  const grad = g.createRadialGradient(x - r * 0.35, y - r * 0.45, r * 0.1, x, y, r);
  grad.addColorStop(0, light);
  grad.addColorStop(1, dark);
  g.fillStyle = grad;
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.fill();
}

function canopy(g, r, x, y, size, z) {
  for (let i = 0; i < 9; i++) {
    puff(g, x + (r() - 0.5) * size * 1.7, y + (r() - 0.5) * size, size * (0.34 + r() * 0.3), z.leaf[1], z.leaf[0]);
  }
  g.fillStyle = z.leaf[2];
  for (let i = 0; i < 40; i++) {
    const a = r() * TAU;
    const d = Math.sqrt(r()) * size;
    g.fillRect(x + Math.cos(a) * d - size * 0.15, y + Math.sin(a) * d * 0.6 - size * 0.25, 2.5, 2);
  }
}

function tree(g, r, x, y, scale, z) {
  const h = 44 * scale;
  const lean = (r() - 0.5) * 12 * scale;
  g.strokeStyle = '#4a3128';
  g.lineWidth = 7 * scale;
  g.beginPath();
  g.moveTo(x, y + 2);
  g.quadraticCurveTo(x - lean, y - h * 0.5, x + lean, y - h);
  g.stroke();
  g.lineWidth = 3 * scale;
  g.beginPath();
  g.moveTo(x, y - h * 0.55);
  g.lineTo(x + 13 * scale, y - h * 0.8);
  g.stroke();
  g.strokeStyle = 'rgba(255,220,180,0.35)';
  g.lineWidth = 1.5;
  g.beginPath();
  g.moveTo(x - 2 * scale, y);
  g.quadraticCurveTo(x - lean - 2, y - h * 0.5, x + lean - 2, y - h);
  g.stroke();
  canopy(g, r, x + lean, y - h - 8 * scale, 24 * scale, z);
}

function crystal(g, r, x, y, s) {
  for (let i = -1; i <= 1; i++) {
    const h = s * (1 - Math.abs(i) * 0.35);
    const cx = x + i * s * 0.35;
    poly(g, [cx - s * 0.16, y, cx - s * 0.1, y - h * 0.75, cx + i * 4, y - h, cx + s * 0.16, y - h * 0.7, cx + s * 0.18, y], '#6fb7d9');
    poly(g, [cx - s * 0.16, y, cx - s * 0.1, y - h * 0.75, cx + i * 4, y - h, cx, y], '#c5f0ff');
  }
}

// The hanging rock body: an outline, then shaded facets, strata and cracks inside it.
function rockBody(g, r, w, depth, z, base) {
  const n = Math.max(6, Math.round(w / 24));
  const edge = [0, 6];
  for (let i = 1; i < n; i++) {
    const x = (w * i) / n + (r() - 0.5) * 10;
    const mid = 1 - Math.abs(i / n - 0.5) * 2;
    const y = 18 + (depth - 20) * (0.18 + 0.82 * Math.pow(mid, 0.7)) * (0.7 + r() * 0.3) + (i % 2 ? 9 : -4);
    edge.push(x, y);
  }
  edge.push(w, 6);

  g.save();
  g.beginPath();
  g.moveTo(0, 6);
  for (let i = 2; i < edge.length; i += 2) g.lineTo(edge[i], edge[i + 1]);
  g.closePath();
  g.clip();

  const grad = g.createLinearGradient(0, 0, w * 0.35, depth + 10);
  grad.addColorStop(0, base[0]);
  grad.addColorStop(0.45, base[1]);
  grad.addColorStop(1, base[3]);
  g.fillStyle = grad;
  g.fillRect(-10, -10, w + 20, depth + 40);

  // Facets: a lit left face and a shadowed right face on each chunk.
  for (let i = 0; i < w / 16; i++) {
    const x = r() * w;
    const y = 12 + r() * depth * 0.8;
    const s = 9 + r() * 20;
    poly(g, [x, y, x + s * 0.55, y - s * 0.25, x + s * 0.4, y + s * 0.9, x - s * 0.2, y + s * 0.5], 'rgba(255,230,200,0.13)');
    poly(g, [x + s * 0.55, y - s * 0.25, x + s, y + s * 0.3, x + s * 0.4, y + s * 0.9], 'rgba(20,10,25,0.24)');
  }
  // Strata.
  for (let band = 0; band < 3; band++) {
    const y = 24 + band * depth * 0.24 + r() * 6;
    g.strokeStyle = band % 2 ? 'rgba(255,225,190,0.2)' : 'rgba(30,15,30,0.25)';
    g.lineWidth = 2 + r() * 2;
    g.beginPath();
    g.moveTo(-5, y);
    for (let x = 20; x <= w + 20; x += 22) g.lineTo(x, y + (r() - 0.5) * 9);
    g.stroke();
  }
  // Cracks.
  g.strokeStyle = 'rgba(20,10,20,0.45)';
  g.lineWidth = 1.2;
  for (let i = 0; i < w / 60 + 1; i++) {
    let x = r() * w;
    let y = 14 + r() * 14;
    g.beginPath();
    g.moveTo(x, y);
    for (let j = 0; j < 4; j++) {
      x += (r() - 0.5) * 16;
      y += 5 + r() * 9;
      g.lineTo(x, y);
    }
    g.stroke();
  }
  // Grain.
  for (let i = 0; i < w * depth * 0.012; i++) {
    g.fillStyle = r() < 0.5 ? 'rgba(255,240,220,0.18)' : 'rgba(15,5,15,0.22)';
    g.fillRect(r() * w, 8 + r() * depth, 1.6, 1.6);
  }
  // Soil and the shade the cap throws.
  g.fillStyle = z.soil;
  g.beginPath();
  g.moveTo(-4, 4);
  g.lineTo(w + 4, 4);
  for (let x = w + 4; x >= -4; x -= 12) g.lineTo(x, 17 + r() * 7);
  g.fill();
  const shade = g.createLinearGradient(0, 8, 0, 34);
  shade.addColorStop(0, 'rgba(10,5,20,0.45)');
  shade.addColorStop(1, 'rgba(10,5,20,0)');
  g.fillStyle = shade;
  g.fillRect(-4, 8, w + 8, 26);
  g.restore();

  // Rim light along the lit side.
  g.strokeStyle = z.rim;
  g.lineWidth = 1.6;
  g.beginPath();
  g.moveTo(0, 8);
  for (let i = 2; i < edge.length / 2; i += 2) g.lineTo(edge[i] + 1, edge[i + 1] - 1);
  g.stroke();
  return edge;
}

// The Blender grass cap, tinted once per palette like the stone.
const grassTinted = new Map();
function grassFor(bin, grass) {
  const key = bin + grass[0] + grass[2];
  let c = grassTinted.get(key);
  if (c) return c;
  const b = GRASS_BINS[bin];
  c = make(b.w, b.h);
  const t = c.getContext('2d');
  t.drawImage(grassImg, b.x, b.y, b.w, b.h, 0, 0, b.w, b.h);
  t.globalCompositeOperation = 'multiply';
  const grad = t.createLinearGradient(0, 0, 0, b.h);
  grad.addColorStop(0, grass[3]);
  grad.addColorStop(0.45, grass[2]);
  grad.addColorStop(1, grass[0]);
  t.fillStyle = grad;
  t.fillRect(0, 0, b.w, b.h);
  t.globalCompositeOperation = 'destination-in';
  t.drawImage(grassImg, b.x, b.y, b.w, b.h, 0, 0, b.w, b.h);
  grassTinted.set(key, c);
  return c;
}

function grassCap(g, r, w, z) {
  if (!grassImg) return grassCapCode(g, r, w, z);
  let bin = 0;
  for (let i = 1; i < GRASS_BINS.length; i++) {
    if (Math.abs(Math.log(w / GRASS_BINS[i].wb)) < Math.abs(Math.log(w / GRASS_BINS[bin].wb))) bin = i;
  }
  const b = GRASS_BINS[bin];
  const sx = w / b.wb;
  g.save();
  if (r() < 0.5) { g.translate(w, 0); g.scale(-1, 1); }
  g.drawImage(grassFor(bin, z.grass), -GRASS_PAD * sx, -GRASS_TOP, b.cw * sx, b.ch);
  g.restore();
}

function grassCapCode(g, r, w, z) {
  round(g, -5, -1, w + 10, 13, 6);
  g.fillStyle = z.grass[1];
  g.fill();
  g.fillStyle = z.grass[0];
  g.fillRect(-2, 7, w + 4, 4);
  // Overhanging clumps.
  for (let x = 2; x < w; x += 7 + r() * 9) {
    g.fillStyle = r() < 0.5 ? z.grass[0] : z.grass[1];
    g.beginPath();
    g.ellipse(x, 9 + r() * 3, 4 + r() * 3, 3 + r() * 6, 0, 0, TAU);
    g.fill();
  }
  g.fillStyle = z.grass[2];
  g.fillRect(-2, 0, w + 4, 3.5);
  // Blades.
  for (let x = -2; x < w + 2; x += 2.6 + r() * 3.4) {
    g.strokeStyle = z.grass[1 + Math.floor(r() * 3)];
    g.lineWidth = 1.2;
    const h = 3 + r() * (r() < 0.12 ? 11 : 6);
    g.beginPath();
    g.moveTo(x, 2);
    g.quadraticCurveTo(x + (r() - 0.5) * 3, -h * 0.6, x + (r() - 0.5) * 8, -h);
    g.stroke();
  }
}

function dressing(g, r, w, z, zone) {
  for (let i = 0; i < w / 55; i++) {
    const x = 8 + r() * (w - 16);
    const h = 5 + r() * 7;
    g.strokeStyle = z.grass[0];
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(x, 1);
    g.lineTo(x, -h);
    g.stroke();
    g.fillStyle = z.flower[Math.floor(r() * 3)];
    for (let p = 0; p < 5; p++) {
      g.beginPath();
      g.arc(x + Math.cos((p / 5) * TAU) * 2.4, -h + Math.sin((p / 5) * TAU) * 2.4, 1.7, 0, TAU);
      g.fill();
    }
    g.fillStyle = '#7a4a1e';
    g.fillRect(x - 1, -h - 1, 2, 2);
  }
  for (let i = 0; i < w / 90; i++) {
    const x = 10 + r() * (w - 20);
    const s = 4 + r() * 6;
    g.fillStyle = z.rock[2];
    g.beginPath();
    g.ellipse(x, 0, s, s * 0.6, 0, Math.PI, TAU);
    g.fill();
    g.fillStyle = z.rock[0];
    g.beginPath();
    g.ellipse(x - s * 0.25, -s * 0.2, s * 0.5, s * 0.3, 0, Math.PI, TAU);
    g.fill();
  }
  if (zone === 2) {
    if (w >= 160) crystal(g, r, w * (0.15 + r() * 0.1), 0, 24 + r() * 14);
  } else if (w >= 180) {
    tree(g, r, r() < 0.5 ? w * 0.12 : w * 0.88, 0, 0.8 + r() * 0.35, z);
  }
}

function vines(g, r, w, z, edge) {
  for (let i = 0; i < w / 48; i++) {
    const j = 2 * (1 + Math.floor(r() * (edge.length / 2 - 2)));
    let x = edge[j];
    let y = edge[j + 1] - 6;
    const len = 16 + r() * 46;
    const sway = (r() - 0.5) * 18;
    g.strokeStyle = z.leaf[0];
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + sway, y + len * 0.5, x + sway * 0.4, y + len);
    g.stroke();
    for (let t = 0.2; t <= 1; t += 0.2) {
      const u = 1 - t;
      const lx = u * u * x + 2 * u * t * (x + sway) + t * t * (x + sway * 0.4);
      const ly = u * u * y + 2 * u * t * (y + len * 0.5) + t * t * (y + len);
      g.fillStyle = z.leaf[1 + Math.floor(r() * 2)];
      g.beginPath();
      g.ellipse(lx + (r() < 0.5 ? -3 : 3), ly, 3.4, 1.8, r() * 3, 0, TAU);
      g.fill();
    }
  }
}

export function isleSprite(q, idx, k) {
  const z = ZONES[q.zone];
  const r = rng(idx * 977 + 13);
  const depth = Math.min(64, 26 + q.w * 0.11);
  const w = q.w + ISLE_PAD_X * 2;
  const h = ISLE_PAD_TOP + depth + ISLE_PAD_BOTTOM;
  return paint(w, h, k, (g) => {
    g.translate(ISLE_PAD_X, ISLE_PAD_TOP);
    if (q.kind === 'crumble') {
      const sand = ['#e0c090', '#bf9a70', '#96775a', '#6c5343'];
      (islesImg ? stoneBody : rockBody)(g, r, q.w, depth * 0.72, { ...z, soil: '#8a6b4c' }, sand, 0);
      // Loose slabs with gaps between them say "this will not hold".
      for (let x = -3; x < q.w; x += 27) {
        const sw = Math.min(24, q.w + 3 - x);
        round(g, x, -2 + r() * 2, sw, 12, 3);
        g.fillStyle = '#d7b284';
        g.fill();
        g.fillStyle = '#f1d6ab';
        g.fillRect(x + 2, -1, sw - 4, 3);
      }
      g.strokeStyle = '#5d4232';
      g.lineWidth = 2;
      for (let x = 14; x < q.w - 8; x += 27) {
        g.beginPath();
        g.moveTo(x, 8);
        g.lineTo(x + 7, 20);
        g.lineTo(x + 1, 29);
        g.lineTo(x + 6, 36);
        g.stroke();
      }
      return;
    }
    const edge = (islesImg ? stoneBody : rockBody)(g, r, q.w, depth, z, z.rock);
    if (!edge.roots) vines(g, r, q.w, z, edge);
    if (q.kind === 'moss') {
      const wet = { ...z, grass: ['#1f7a63', '#2fa283', '#55cda6', '#b5ffe2'] };
      grassCap(g, r, q.w, wet);
      for (let x = 6; x < q.w - 4; x += 11) {
        const len = 8 + r() * 14;
        g.strokeStyle = '#3fbb96';
        g.lineWidth = 3;
        g.beginPath();
        g.moveTo(x, 9);
        g.lineTo(x, 9 + len);
        g.stroke();
        g.fillStyle = '#d8fff0';
        g.beginPath();
        g.arc(x, 11 + len, 1.6, 0, TAU);
        g.fill();
      }
      // Wet shine: this is the slippery one.
      g.fillStyle = 'rgba(255,255,255,0.55)';
      for (let x = 8; x < q.w - 20; x += 46) g.fillRect(x, 1, 20, 2);
    } else {
      grassCap(g, r, q.w, z);
      if (q.camp === undefined) dressing(g, r, q.w, z, q.zone);
    }
    if (q.move) {
      // A brass keel marks isles that drift.
      for (const x of [q.w * 0.25, q.w * 0.75]) {
        g.fillStyle = 'rgba(255,209,102,0.25)';
        g.beginPath();
        g.arc(x, 20, 10, 0, TAU);
        g.fill();
        puff(g, x, 20, 5.5, '#fff2b8', '#b87718');
      }
    }
  });
}

export function boulderSprite(b, k) {
  const r = rng(771);
  return paint(b.w + 16, b.h + 16, k, (g) => {
    g.translate(8, 8);
    round(g, 0, 0, b.w, b.h, 28);
    g.save();
    g.clip();
    const grad = g.createLinearGradient(0, 0, b.w * 0.6, b.h);
    grad.addColorStop(0, '#a7a1c4');
    grad.addColorStop(0.5, '#6d678c');
    grad.addColorStop(1, '#3b3757');
    g.fillStyle = grad;
    g.fillRect(0, 0, b.w, b.h);
    for (let i = 0; i < 18; i++) {
      const x = r() * b.w;
      const y = r() * b.h;
      const s = 8 + r() * 18;
      poly(g, [x, y, x + s * 0.6, y - s * 0.3, x + s * 0.4, y + s * 0.6], 'rgba(255,255,255,0.12)');
      poly(g, [x + s * 0.6, y - s * 0.3, x + s, y + s * 0.3, x + s * 0.4, y + s * 0.6], 'rgba(10,5,30,0.22)');
    }
    for (let i = 0; i < 260; i++) {
      g.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.2)' : 'rgba(10,5,25,0.25)';
      g.fillRect(r() * b.w, r() * b.h, 1.7, 1.7);
    }
    g.restore();
    g.strokeStyle = '#2a2644';
    g.lineWidth = 2.5;
    g.beginPath();
    g.moveTo(30, 6);
    g.lineTo(52, 30);
    g.lineTo(44, 48);
    g.lineTo(58, 68);
    g.moveTo(52, 30);
    g.lineTo(78, 36);
    g.moveTo(108, 14);
    g.lineTo(94, 44);
    g.lineTo(104, 62);
    g.stroke();
    g.strokeStyle = 'rgba(190,215,255,0.6)';
    g.lineWidth = 2;
    round(g, 1.5, 1.5, b.w - 3, b.h - 3, 27);
    g.stroke();
  });
}

export function skySprite(zi) {
  const c = make(4, 512);
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 512);
  ZONES[zi].sky.forEach((col, i, all) => grad.addColorStop(i / (all.length - 1), col));
  g.fillStyle = grad;
  g.fillRect(0, 0, 4, 512);
  return c;
}

export function sunSprite(zi, k) {
  const core = ['#fffbe8', '#ffe0a0', '#dfe8ff'][zi];
  const glow = [['rgba(255,244,200,0.75)', 'rgba(255,230,170,0)'], ['rgba(255,170,90,0.8)', 'rgba(255,120,90,0)'], ['rgba(170,190,255,0.45)', 'rgba(120,140,220,0)']][zi];
  return paint(460, 460, k, (g) => {
    const grad = g.createRadialGradient(230, 230, 20, 230, 230, 230);
    grad.addColorStop(0, glow[0]);
    grad.addColorStop(1, glow[1]);
    g.fillStyle = grad;
    g.fillRect(0, 0, 460, 460);
    g.fillStyle = core;
    g.beginPath();
    g.arc(230, 230, zi === 1 ? 48 : 34, 0, TAU);
    g.fill();
    if (zi === 2) {
      g.fillStyle = 'rgba(140,155,200,0.45)';
      for (const [x, y, r] of [[220, 218, 8], [243, 236, 11], [224, 246, 5]]) {
        g.beginPath();
        g.arc(x, y, r, 0, TAU);
        g.fill();
      }
    }
  });
}

export function starSprite(k) {
  const r = rng(91);
  return paint(512, 512, k, (g) => {
    for (let i = 0; i < 130; i++) {
      g.fillStyle = `rgba(225,235,255,${0.25 + r() * 0.7})`;
      const s = r() < 0.08 ? 2.4 : 1.2;
      g.fillRect(r() * 508, r() * 508, s, s);
    }
  });
}

export function cloudSprite(zi, seed, k) {
  const r = rng(seed);
  const [light, dark] = [['rgba(255,255,255,0.95)', 'rgba(180,210,235,0)'], ['rgba(255,205,170,0.9)', 'rgba(150,80,140,0)'], ['rgba(130,140,190,0.8)', 'rgba(40,45,90,0)']][zi];
  return paint(380, 170, k, (g) => {
    for (let i = 0; i < 46; i++) {
      const u = r();
      const x = 50 + u * 280;
      const rad = 16 + r() * 34 * Math.sin(u * Math.PI) + 8;
      const y = 118 - r() * 60 * Math.sin(u * Math.PI);
      puff(g, x, y, rad, light, dark);
    }
  });
}

// Far islands, faded toward the sky colour so they read as distant.
export function farSprite(zi, seed, k) {
  const z = ZONES[zi];
  const r = rng(seed);
  return paint(320, 260, k, (g) => {
    g.translate(30, 90);
    rockBody(g, r, 260, 120, z, z.rock);
    grassCap(g, r, 260, z);
    if (seed % 3 === 0) {
      // Ruined arch and columns.
      g.fillStyle = '#cbbfb4';
      for (const [x, h] of [[70, 56], [112, 56], [176, 30]]) {
        g.fillRect(x, -h, 13, h);
        g.fillRect(x - 3, -h - 5, 19, 6);
      }
      g.strokeStyle = '#cbbfb4';
      g.lineWidth = 10;
      g.beginPath();
      g.arc(97, -58, 21, Math.PI, TAU);
      g.stroke();
    } else {
      for (let i = 0; i < 4; i++) tree(g, r, 30 + r() * 200, 0, 0.7 + r() * 0.6, z);
    }
    if (seed % 2 === 0) {
      const x = 150 + r() * 50;
      const fall = g.createLinearGradient(0, 0, 0, 170);
      fall.addColorStop(0, 'rgba(235,250,255,0.95)');
      fall.addColorStop(1, 'rgba(235,250,255,0)');
      g.fillStyle = fall;
      poly(g, [x, 2, x + 14, 2, x + 24, 170, x - 8, 170], fall);
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-atop';
    g.globalAlpha = 0.74;
    g.fillStyle = z.haze;
    g.fillRect(0, 0, 320 * k, 260 * k);
  });
}

export function stormSprite(k) {
  const r = rng(5);
  return paint(512, 150, k, (g) => {
    for (const [light, dark, base, rad] of [['#8a80b8', '#453d70', 46, 40], ['#5c5390', '#2d2750', 78, 46]]) {
      for (let x = 0; x <= 512; x += 32) {
        const y = base + r() * 16;
        const s = rad * (0.65 + r() * 0.45);
        puff(g, x, y, s, light, dark);
        // Repeat the ends so the strip tiles.
        if (x === 0) puff(g, 512, y, s, light, dark);
      }
      g.fillStyle = dark;
      g.fillRect(0, base + 22, 512, 150);
    }
  });
}

export function ringSprite(k) {
  return paint(56, 56, k, (g) => {
    const glow = g.createRadialGradient(28, 28, 8, 28, 28, 27);
    glow.addColorStop(0, 'rgba(255,220,120,0.55)');
    glow.addColorStop(1, 'rgba(255,220,120,0)');
    g.fillStyle = glow;
    g.fillRect(0, 0, 56, 56);
    if (propsImg) { prop(g, 'ring', 0, 0); return; }
    const metal = g.createLinearGradient(16, 16, 40, 40);
    metal.addColorStop(0, '#fff3c4');
    metal.addColorStop(0.45, '#e0a43a');
    metal.addColorStop(1, '#7a4a14');
    g.strokeStyle = '#2c1c12';
    g.lineWidth = 8;
    g.beginPath();
    g.arc(28, 28, 11.5, 0, TAU);
    g.stroke();
    g.strokeStyle = metal;
    g.lineWidth = 5;
    g.stroke();
    g.fillStyle = '#3a2618';
    for (let i = 0; i < 4; i++) {
      g.beginPath();
      g.arc(28 + Math.cos((i / 4) * TAU + 0.78) * 11.5, 28 + Math.sin((i / 4) * TAU + 0.78) * 11.5, 1.3, 0, TAU);
      g.fill();
    }
  });
}

export function rockSprite(k) {
  const r = rng(33);
  return paint(40, 40, k, (g) => {
    if (propsImg) { prop(g, 'rock', 0, 0); return; }
    const pts = [];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      const d = 13 + r() * 5;
      pts.push(20 + Math.cos(a) * d, 20 + Math.sin(a) * d);
    }
    poly(g, pts, '#565272');
    poly(g, [pts[8], pts[9], pts[10], pts[11], pts[12], pts[13], 19, 18], '#a9a5c8');
    poly(g, [pts[0], pts[1], pts[2], pts[3], pts[4], pts[5], 21, 22], '#34314f');
    g.strokeStyle = '#1f1d33';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
    g.closePath();
    g.stroke();
  });
}

export function thornSprite(w, h, k) {
  const r = rng(w * 7 + h);
  return paint(w + 16, 34, k, (g) => {
    if (propsImg) { prop(g, 'thorns', 0, 0, w + 16, 34); return; }
    g.translate(8, 20);
    g.strokeStyle = '#3d1638';
    g.lineWidth = 4;
    for (let i = 0; i < 2; i++) {
      g.beginPath();
      g.moveTo(-3, h - 3);
      for (let x = 6; x <= w + 3; x += 9) g.lineTo(x, h - 3 - r() * 9);
      g.stroke();
    }
    for (let x = 3; x < w; x += 7) {
      const top = -3 - r() * 6;
      const lean = (r() - 0.5) * 8;
      poly(g, [x - 3.5, h - 4, x + lean, top, x + 3.5, h - 4], '#6b2450');
      poly(g, [x + lean * 0.5 - 1.5, (h - 4 + top) * 0.45, x + lean, top, x + lean * 0.5 + 1.5, (h - 4 + top) * 0.45], '#ff7a9c');
    }
  });
}

// One soft arm of the lighthouse beam. The lamp is at the left edge, middle.
// Built from thin slices that fade along the length and across the width,
// so there is no hard edge anywhere for the eye to read as a polygon.
export function beamSprite(k) {
  const W = 440;
  const H = 150;
  return paint(W, H, k, (g) => {
    const step = 1;
    for (let x = 0; x < W; x += step) {
      const u = x / W;
      const half = 5 + x * 0.17;
      const along = Math.pow(1 - u, 1.35) * Math.min(1, x / 18);
      const grad = g.createLinearGradient(0, H / 2 - half, 0, H / 2 + half);
      grad.addColorStop(0, 'rgba(255,236,160,0)');
      grad.addColorStop(0.5, `rgba(255,240,175,${(0.36 * along).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(255,236,160,0)');
      g.fillStyle = grad;
      g.fillRect(x, H / 2 - half, step, half * 2);
    }
  });
}

// Camp tent and lantern post, or the summit lighthouse. Origin is ground level.
export function campSprite(q, k) {
  const w = q.w + 40;
  return paint(w, 260, k, (g) => {
    g.translate(20, 240);
    const r = rng(q.summit ? 401 : 207);
    const z = ZONES[q.zone];
    if (q.summit) {
      const x = q.w / 2;
      dressingRow(g, r, q.w, z, x);
      if (propsImg) {
        prop(g, 'lighthouse', x - 32, -188);
        // Soft glow around the lamp; the beam itself is drawn live by the renderer.
        const lampY = -143;
        const halo = g.createRadialGradient(x, lampY, 4, x, lampY, 46);
        halo.addColorStop(0, 'rgba(255,240,170,0.7)');
        halo.addColorStop(0.45, 'rgba(255,225,140,0.25)');
        halo.addColorStop(1, 'rgba(255,225,140,0)');
        g.fillStyle = halo;
        g.beginPath();
        g.arc(x, lampY, 46, 0, TAU);
        g.fill();
        return;
      }
      const body = g.createLinearGradient(x - 24, 0, x + 24, 0);
      body.addColorStop(0, '#fbf6ff');
      body.addColorStop(0.55, '#c9c0dd');
      body.addColorStop(1, '#6f6790');
      poly(g, [x - 24, 0, x - 17, -126, x + 17, -126, x + 24, 0], body);
      poly(g, [x - 22.6, -24, x - 21.3, -48, x + 21.3, -48, x + 22.6, -24], 'rgba(190,50,100,0.85)');
      poly(g, [x - 20, -72, x - 18.7, -96, x + 18.7, -96, x + 20, -72], 'rgba(190,50,100,0.85)');
      g.fillStyle = '#3a2d4f';
      round(g, x - 8, -26, 16, 26, 8);
      g.fill();
      g.fillStyle = '#ffdc85';
      g.fillRect(x - 3, -66, 6, 10);
      // Gallery, then a soft glowing lantern room under a domed cap.
      const lampY = -143;
      const halo = g.createRadialGradient(x, lampY, 4, x, lampY, 46);
      halo.addColorStop(0, 'rgba(255,240,170,0.7)');
      halo.addColorStop(0.45, 'rgba(255,225,140,0.25)');
      halo.addColorStop(1, 'rgba(255,225,140,0)');
      g.fillStyle = halo;
      g.beginPath();
      g.arc(x, lampY, 46, 0, TAU);
      g.fill();
      g.fillStyle = '#453a62';
      round(g, x - 25, -134, 50, 8, 4);
      g.fill();
      const glass = g.createRadialGradient(x, lampY, 2, x, lampY, 16);
      glass.addColorStop(0, '#fffbe0');
      glass.addColorStop(0.6, '#ffe9a0');
      glass.addColorStop(1, '#f2c45e');
      g.fillStyle = glass;
      round(g, x - 14, -155, 28, 22, 9);
      g.fill();
      g.strokeStyle = '#453a62';
      g.lineWidth = 2.2;
      g.beginPath();
      g.moveTo(x - 4.5, -153);
      g.lineTo(x - 4.5, -135);
      g.moveTo(x + 4.5, -153);
      g.lineTo(x + 4.5, -135);
      g.stroke();
      round(g, x - 14, -155, 28, 22, 9);
      g.stroke();
      g.fillStyle = '#c7436a';
      g.beginPath();
      g.moveTo(x - 18, -153);
      g.bezierCurveTo(x - 18, -176, x + 18, -176, x + 18, -153);
      g.quadraticCurveTo(x, -158, x - 18, -153);
      g.fill();
      g.fillStyle = 'rgba(255,170,190,0.65)';
      g.beginPath();
      g.moveTo(x - 14, -158);
      g.bezierCurveTo(x - 13, -170, x - 4, -173, x + 1, -172);
      g.bezierCurveTo(x - 6, -167, x - 9, -163, x - 9, -157);
      g.fill();
      return;
    }
    const x = q.w * 0.18;
    if (propsImg) {
      prop(g, 'tent', x - 55, -57.5); // sits on the grass, not above it
    } else {
      poly(g, [x - 40, 0, x - 2, -52, x + 40, 0], '#b84438');
      poly(g, [x - 40, 0, x - 2, -52, x - 6, 0], '#ea6c50');
      poly(g, [x - 13, 0, x - 3, -36, x + 9, 0], '#3a1a22');
      poly(g, [x - 13, 0, x - 3, -36, x - 7, 0], '#ffb066');
      g.strokeStyle = '#7a2a28';
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(x - 2, -52);
      g.lineTo(x - 24, 0);
      g.moveTo(x - 2, -52);
      g.lineTo(x + 24, 0);
      g.stroke();
      g.strokeStyle = '#e9d6b0';
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(x - 2, -52);
      g.lineTo(x - 52, 0);
      g.moveTo(x - 2, -52);
      g.lineTo(x + 52, 0);
      g.stroke();
    }
    // Crates and a barrel.
    for (const [cx, cy, s] of [[x + 60, -18, 18], [x + 80, -14, 14], [x + 63, -32, 14]]) {
      g.fillStyle = '#9a6a3c';
      g.fillRect(cx, cy, s, s);
      g.strokeStyle = '#4f3420';
      g.lineWidth = 2;
      g.strokeRect(cx + 1, cy + 1, s - 2, s - 2);
      g.beginPath();
      g.moveTo(cx + 2, cy + 2);
      g.lineTo(cx + s - 2, cy + s - 2);
      g.stroke();
    }
    g.fillStyle = '#4a342b';
    g.fillRect(q.w * 0.82, -68, 5, 68);
    g.fillStyle = '#a98a6e';
    g.fillRect(q.w * 0.82, -68, 1.5, 68);
    // Fire ring.
    for (let i = -3; i <= 3; i++) puff(g, q.w * 0.56 + i * 6, -2, 4.5, '#b7aec2', '#4d4660');
    g.strokeStyle = '#5a3a26';
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(q.w * 0.56 - 14, -3);
    g.lineTo(q.w * 0.56 + 12, -10);
    g.moveTo(q.w * 0.56 + 14, -3);
    g.lineTo(q.w * 0.56 - 12, -10);
    g.stroke();
  });
}

function dressingRow(g, r, w, z, keepClear) {
  for (let i = 0; i < 9; i++) {
    const x = 16 + r() * (w - 32);
    if (Math.abs(x - keepClear) < 60) continue;
    crystal(g, r, x, 0, 12 + r() * 22);
  }
}

// A sheet of rain that tiles in both directions.
export function rainSprite(k) {
  const r = rng(63);
  return paint(512, 512, k, (g) => {
    g.lineWidth = 1.2;
    for (let i = 0; i < 70; i++) {
      const x = 8 + r() * 496;
      const y = r() * 490;
      g.strokeStyle = `rgba(170,195,255,${0.18 + r() * 0.3})`;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x - 3, y + 12 + r() * 9);
      g.stroke();
    }
  });
}
