// Canvas 2D drawing. Anything with gradients or many paths is drawn once into an
// offscreen sprite; a frame is mostly drawImage and a handful of shapes.
import { CFG, CLIMB_KEYS, windStrength, WORLD_W } from './sim.js';
import {
  ISLE_PAD_X, ISLE_PAD_TOP, ISLE_PAD_BOTTOM, rng,
  isleSprite, skySprite, sunSprite, starSprite, cloudSprite, farSprite,
  stormSprite, ringSprite, rockSprite, thornSprite, campSprite, rainSprite, beamSprite,
} from './art.js';
import { BAND, zoneOfBand } from './endless.js';

const TAU = Math.PI * 2;
const BRAID = [5, 4];
const SOLID = [];
export const view = { w: 1280, h: 720, k: 1, camX: 0, camY: 0 };

let ctx;
let canvas;
let sprites = [];
let camps = [];
let thorns = [];
let skies = [];
let suns = [];
let stars = null;
let rainSheet = null;
let clouds = [];
let far = [];
let stormTile = null;
let ring = null;
let rock = null;
let beam = null;
let scenery = [];
let zoneTops = [0, -2800, -5500];
let builtFor = '';
let builtLevel = null;

export function initRender(c) {
  canvas = c;
  ctx = c.getContext('2d', { alpha: false });
  return ctx;
}

let touchSigns = false;
let tapSigns = false;
// With the line set to tap to toggle, the signs that say "hold" say "tap" instead.
function tapWords(str) {
  return str.replace('HOLD the mouse (or E)', 'TAP the mouse (or E)')
    .replace('Touch a ring and HOLD (or hold LINE)', 'Touch a ring (or tap LINE)')
    .replace('let go on the way up', 'tap again to let go on the way up');
}
// Tips are worded for the on-screen buttons while those are showing.
export function setTouchSigns(on, tap = false) { touchSigns = on; tapSigns = tap; }

let endlessView = false;
export function setEndlessView(on) {
  endlessView = on;
  builtFor = '';
}

export function buildSprites(world, level) {
  const k = view.k;
  const key = k.toFixed(3);
  // Isle pictures belong to one level: a race course and the solo climb share no shapes, so a new
  // level always repaints them, even at the same screen size.
  if (key === builtFor && level === builtLevel) return;
  builtFor = key;
  builtLevel = level;
  // An endless world can hold thousands of isles; only paint those near the climber now.
  const py = world.player.y;
  sprites = world.platforms.map((q, i) => (endlessView && Math.abs(q.y - py) > 3000 ? null : isleSprite(q, i, k)));
  camps = world.platforms.map((q) => (q.camp !== undefined || q.summit ? campSprite(q, k) : null));
  thorns = world.hazards.map((z) => thornSprite(z.w, z.h, k));
  skies = [0, 1, 2].map(skySprite);
  // Backgrounds are soft, so they can be painted at a lower resolution.
  const soft = k * 0.75;
  suns = [0, 1, 2].map((z) => sunSprite(z, soft));
  stars = starSprite(k);
  rainSheet = rainSprite(k);
  clouds = [0, 1, 2].map((z) => [cloudSprite(z, 11 + z, soft), cloudSprite(z, 57 + z, soft)]);
  far = [0, 1, 2].map((z) => [farSprite(z, 2 + z * 6, soft), farSprite(z, 3 + z * 6, soft)]);
  stormTile = stormSprite(k);
  ring = ringSprite(k);
  rock = rockSprite(k);
  beam = beamSprite(k);

  const r = rng(4242);
  scenery = [];
  for (let i = 0; i < 80; i++) {
    const cloud = i % 2 === 0;
    const depth = i % 4 < 2 ? 0.18 : 0.36;
    scenery.push({ x: r() * 2400 - 400, y: 500 - r() * 9400, depth, cloud, v: (i >> 2) % 2, size: depth > 0.3 ? 0.5 + r() * 0.18 : 0.3 + r() * 0.12 });
  }
  // Far things are drawn first.
  scenery.sort((a, b2) => a.depth - b2.depth);
  zoneTops = [0, -2760, -5500];
  view.top = level.top;
}

// Zone blend for the sky: 0..2, smooth across boundaries.
export function zoneAt(y) {
  if (endlessView) {
    // Zones repeat 0, 1, 2, 1, 0 ... every BAND metres, blended across each seam.
    const u = Math.max(0, -y) / BAND;
    const n = Math.round(u);
    const mix = Math.min(1, Math.max(0, ((u - n) * BAND + 300) / 600));
    const a = zoneOfBand(Math.max(0, n - 1));
    const b = zoneOfBand(n);
    return a + (b - a) * mix;
  }
  let z = 0;
  for (let i = 1; i < 3; i++) z += Math.min(1, Math.max(0, (zoneTops[i] + 300 - y) / 600));
  return z;
}

export const particles = Array.from({ length: 400 }, () => ({ x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, size: 3, color: '#fff', g: 0 }));
let pHead = 0;
export function emit(x, y, n, color, speed, gravity = 500, size = 4, up = 0) {
  for (let i = 0; i < n; i++) {
    const p = particles[pHead];
    pHead = (pHead + 1) % particles.length;
    const a = Math.random() * TAU;
    const s = speed * (0.35 + Math.random() * 0.65);
    p.x = x;
    p.y = y;
    p.vx = Math.cos(a) * s;
    p.vy = Math.sin(a) * s - up;
    p.life = p.max = 0.35 + Math.random() * 0.45;
    p.size = size * (0.6 + Math.random() * 0.8);
    p.color = color;
    p.g = gravity;
  }
}

const scarf = new Float32Array(16);
let windNow = 0;     // the push on the climber this frame, for the scarf
export function resetScarf(x, y) {
  for (let i = 0; i < 16; i += 2) { scarf[i] = x; scarf[i + 1] = y; }
}

// Hero drawn in Blender: 5 x 3 cells of 128 px. 0-7 run, 8 stand, 9 rising, 10 falling,
// 11 rope hang (no front arm), 12 the front arm on its own. See tools/blender/hero_sheet.py.
const sheet = new Image();
let sheetReady = false;
// The game waits for this (as for the other pictures), so the climber never pops from the stand-in drawing to the real one.
export const heroReady = new Promise((done) => {
  sheet.onload = () => { sheetReady = true; done(); };
  sheet.onerror = () => done();
});
sheet.src = 'assets/hero-sheet.png';
const CELL = 128;
const HERO_S = 45.8 / CELL;      // game px per sheet px
const HERO_OX = 58.6;            // sheet px of the hero's centre line in a cell
const HERO_OY = 115.7;           // sheet px of the soles in a cell
const SHOULDER_X = 61.8;
const SHOULDER_Y = 41.7;
const ARM_LEN = 35 * HERO_S;     // shoulder to the middle of the glove, in game px
const GLOVE = '#995e40';

// The back arm is the front arm's picture in shadow, made once.
let backArm = null;
function backArmSheet() {
  if (backArm || !sheetReady) return backArm;
  const c = document.createElement('canvas');
  c.width = CELL;
  c.height = CELL;
  const g = c.getContext('2d');
  g.drawImage(sheet, 2 * CELL, 2 * CELL, CELL, CELL, 0, 0, CELL, CELL);
  g.globalCompositeOperation = 'source-atop';
  g.fillStyle = 'rgba(40,20,50,0.38)';
  g.fillRect(0, 0, CELL, CELL);
  backArm = c;
  return c;
}

// One arm from the shoulder (sx, sy) to (tx, ty) in the hero's own frame, stretched a little if it
// has to, so the glove lands exactly where it grips.
function armTo(g, img, sx, sy, tx, ty, fromSheet) {
  const dx = tx - sx;
  const dy = ty - sy;
  const k = Math.max(0.72, Math.min(1.55, Math.hypot(dx, dy) / ARM_LEN));
  const sz = CELL * HERO_S;
  g.save();
  g.translate(sx, sy);
  g.rotate(Math.atan2(dy, dx));
  g.scale(k, 1);
  if (fromSheet) g.drawImage(img, 2 * CELL, 2 * CELL, CELL, CELL, -SHOULDER_X * HERO_S, -SHOULDER_Y * HERO_S, sz, sz);
  else g.drawImage(img, 0, 0, CELL, CELL, -SHOULDER_X * HERO_S, -SHOULDER_Y * HERO_S, sz, sz);
  g.restore();
}

// A ledge climb, drawn from the hero sheet: hang from both hands on the lip, haul the chest up with
// a strain in the shoulders, lean in and roll a knee over the edge, then stand. Called with the
// canvas already moved to the climber's feet; `lip` is the edge being climbed, in world units.
function drawClimber(g, cx, feet, f, u, lip, t) {
  const [hang, haul, knee] = CLIMB_KEYS;
  const sz = CELL * HERO_S;
  const smooth = (a, b, v) => { const x = Math.max(0, Math.min(1, (v - a) / (b - a))); return x * x * (3 - 2 * x); };
  // Lean toward the isle as the weight goes over the edge, and straighten up to stand.
  const lean = f * (0.34 * smooth(haul - 0.1, knee, u) - 0.34 * smooth(knee + 0.04, 1, u));
  // Effort: a small quiver while hauling, none while hanging still or standing.
  const strain = u > hang && u < haul ? Math.sin(t * 19) * 0.45 * Math.sin(Math.PI * (u - hang) / (haul - hang)) : 0;
  const cell = u < haul ? 11 : u < knee + 0.1 ? 9 : 8;
  const handsOn = u < knee + 0.02;
  const pivot = 13;   // the hips, above the feet
  g.save();
  g.translate(cx, feet + strain);
  g.translate(0, -pivot);
  g.rotate(lean);
  g.translate(0, pivot);
  g.scale(f, 1);
  // The lip in the hero's own (turned, leaned) frame.
  const wx = lip.x - cx;
  const wy = lip.y - (feet + strain) + pivot;
  const c = Math.cos(-lean);
  const s = Math.sin(-lean);
  const lx = (wx * c - wy * s) * f;
  const ly = wx * s + wy * c - pivot;
  const shx = (SHOULDER_X - HERO_OX) * HERO_S;
  const shy = (SHOULDER_Y - HERO_OY) * HERO_S;
  g.imageSmoothingQuality = 'high';
  const back = backArmSheet();
  // The far arm reaches a little further onto the isle, to the darker glove.
  if (handsOn && back) armTo(g, back, shx - 2.2, shy + 0.8, lx + 3.5, ly + 0.5, false);
  g.drawImage(sheet, (cell % 5) * CELL, Math.floor(cell / 5) * CELL, CELL, CELL, -HERO_OX * HERO_S, -HERO_OY * HERO_S, sz, sz);
  if (handsOn) armTo(g, sheet, shx, shy, lx, ly + 0.5, true);
  g.restore();
  return handsOn;
}

let squash = 0;
let wasAir = false;
let climbEnd = false;
let stride = 0;

function limb(g, x0, y0, x1, y1, x2, y2, width, color) {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.beginPath();
  g.moveTo(x0, y0);
  g.lineTo(x1, y1);
  g.lineTo(x2, y2);
  g.stroke();
}

function drawHero(g, x, y, p, t, dt, anchor, armOnly = false, lip = null) {
  const cx = x + CFG.w / 2;
  const feet = y + CFG.h;
  const f = p.face;
  const air = p.ground < 0;
  // A climb ends standing, not landing, so it gets no squash.
  if (wasAir && !air && !climbEnd) squash = 1;
  wasAir = air && !p.climb;
  climbEnd = false;
  squash = Math.max(0, squash - dt * 7);
  const running = !air && Math.abs(p.vx) > 30;
  if (running) stride += dt * Math.abs(p.vx) * 0.058;

  // Scarf: a short chain that trails the neck.
  scarf[0] = cx - f * 4;
  scarf[1] = y + (sheetReady ? 8.5 : 13);
  const follow = Math.min(1, dt * 30);
  for (let i = 2; i < 16; i += 2) {
    const tx = scarf[i - 2] - f * 4 - p.vx * 0.008 + windNow * 0.011 * (i > 2 ? 1 : 0.4);
    const ty = scarf[i - 1] + 1.4 - p.vy * 0.006 + Math.sin(t * 9 + i) * 0.7;
    scarf[i] += (tx - scarf[i]) * follow;
    scarf[i + 1] += (ty - scarf[i + 1]) * follow;
    // Never let a segment stretch, however fast the fling.
    const sx = scarf[i] - scarf[i - 2];
    const sy = scarf[i + 1] - scarf[i - 1];
    const len = Math.sqrt(sx * sx + sy * sy);
    if (len > 6) { scarf[i] = scarf[i - 2] + (sx / len) * 6; scarf[i + 1] = scarf[i - 1] + (sy / len) * 6; }
  }
  g.lineCap = 'round';
  g.lineJoin = 'round';

  // Contact shadow.
  if (!air) {
    g.fillStyle = 'rgba(20,10,30,0.3)';
    g.beginPath();
    g.ellipse(cx, feet + 1, 13, 3, 0, 0, TAU);
    g.fill();
  }

  g.save();
  g.translate(cx, feet);
  g.scale(1 + squash * 0.18, 1 - squash * 0.18);
  g.translate(-cx, -feet);

  if (sheetReady && p.climb && lip) {
    const gripping = drawClimber(g, cx, feet, f, p.climb.u, lip, t);
    g.restore();
    if (gripping) {
      // The gloves over the grass of the lip, fingers curled onto it, so the grip reads at a glance.
      // The far hand sits a little further in and a shade darker.
      const inward = p.climb.inward;
      g.strokeStyle = 'rgba(36,26,46,0.8)';
      g.lineWidth = 0.9;
      for (const [off, color] of [[4, '#7d4a32'], [0.5, GLOVE]]) {
        g.fillStyle = color;
        g.beginPath();
        g.ellipse(lip.x + inward * off, lip.y + 0.6, 2.5, 1.8, 0, 0, TAU);
        g.fill();
        g.stroke();
      }
    }
    scarfTail(g);
    return;
  }

  if (sheetReady) {
    const bob = !air && !running ? Math.sin(t * 2.6) * 0.5 : 0;
    let cell = 8;
    if (anchor && !armOnly) cell = 11;
    else if (air) cell = p.vy < 0 ? 9 : 10;
    else if (running) cell = Math.floor(((stride / TAU) % 1) * 8 + 8) % 8;
    g.save();
    g.translate(cx, feet + bob);
    // Knocked about: a quick wobble about the waist while stunned.
    if (p.stun > 0) {
      g.translate(0, -16);
      g.rotate(Math.sin(t * 34) * 0.22 * Math.min(1, p.stun * 3));
      g.translate(0, 16);
    }
    g.scale(f, 1);
    g.imageSmoothingQuality = 'high';
    const dx = -HERO_OX * HERO_S;
    const dy = -HERO_OY * HERO_S;
    const sz = CELL * HERO_S;
    g.drawImage(sheet, (cell % 5) * CELL, Math.floor(cell / 5) * CELL, CELL, CELL, dx, dy, sz, sz);
    if (anchor) {
      // The front arm is its own picture, turned to point along the rope.
      const shx = (SHOULDER_X - HERO_OX) * HERO_S;
      const shy = (SHOULDER_Y - HERO_OY) * HERO_S;
      const ang = Math.atan2(anchor.y - (feet + shy), (anchor.x - cx) * f - shx);
      g.translate(shx, shy);
      g.rotate(ang);
      g.drawImage(sheet, 2 * CELL, 2 * CELL, CELL, CELL, -SHOULDER_X * HERO_S, -SHOULDER_Y * HERO_S, sz, sz);
    }
    g.restore();
    g.restore();
    scarfTail(g);
    return;
  }

  const hipY = y + 24;
  const breathe = !air && !running ? Math.sin(t * 2.6) * 0.6 : 0;
  const INK = '#241a2e';
  // Limbs are single strokes: a second outline stroke under each one caused long
  // frames on integrated graphics, so the dark edge comes from darker colours instead.
  const inked = (x0, y0, x1, y1, x2, y2, width, color) => limb(g, x0, y0, x1, y1, x2, y2, width + 0.6, color);
  const mitten = (mx, my) => {
    g.fillStyle = '#8a4f2c';
    g.strokeStyle = INK;
    g.lineWidth = 1.3;
    g.beginPath();
    g.arc(mx, my, 3.8, 0, TAU);
    g.fill();
    g.stroke();
  };

  // Navy legs and oversized laced boots.
  for (let leg = 0; leg < 2; leg++) {
    const hx = cx + (leg ? 3.5 : -3.5);
    let fx = hx;
    let fy = feet - 2;
    let kx = hx + f * 0.8;
    let ky = y + 28.5;
    if (running) {
      const s = stride + leg * Math.PI;
      fx = hx + Math.sin(s) * 7 * f;
      fy = feet - 2 - Math.max(0, Math.cos(s)) * 6;
      kx = (hx + fx) / 2 + f * 3;
      ky = (hipY + fy) / 2;
    } else if (air) {
      const tuck = p.vy < 0 ? 1 : 0.35;
      fx = hx - f * (leg ? 6 : 1) * tuck;
      fy = feet - 1 - (leg ? 6 : 2) * tuck;
      kx = hx + f * (leg ? 2 : 6) * tuck;
      ky = y + 28;
    }
    inked(hx, hipY, kx, ky, fx, fy - 2, 5, leg ? '#2c3a5e' : '#1d2640');
    inked(fx - f * 1.5, fy - 2, fx - f, fy, fx + f * 3.5, fy, 4.8, leg ? '#8f5226' : '#6a3a1a');
    g.fillStyle = '#f0d9a8';
    g.fillRect(fx - 0.5, fy - 3.4, 2, 1.2);
  }

  // Back arm.
  const shoulderY = y + 16 + breathe;
  const swing = running ? Math.sin(stride) * 6 : 0;
  const backY = shoulderY + (air ? 3 : 9);
  inked(cx - f * 3, shoulderY, cx - f * 6 - swing * 0.5, shoulderY + 5, cx - f * 5 - swing, backY, 4.6, '#a97414');
  mitten(cx - f * 5 - swing, backY + 1);

  // Long oilskin coat that flares in the air.
  const top = y + 12 + breathe;
  const hem = y + 25.5;
  const flare = air ? Math.min(3, Math.abs(p.vy) * 0.006) : 0;
  g.fillStyle = '#f2b824';
  g.strokeStyle = INK;
  g.lineWidth = 1.5;
  g.beginPath();
  g.moveTo(cx - 7, top);
  g.lineTo(cx + 7, top);
  g.lineTo(cx + 9 - (f < 0 ? 0 : flare * 0.3), hem);
  g.lineTo(cx - 9 - (f > 0 ? flare : 0) + (f < 0 ? flare * 0.3 : 0), hem);
  g.closePath();
  g.fill();
  g.stroke();
  g.fillStyle = '#ffd65a';
  g.fillRect(cx - 6, top + 2, 3.2, 11);
  g.fillStyle = '#b97f16';
  g.fillRect(cx + 3.5, top + 2, 3, 11.5);
  g.fillStyle = INK;
  g.fillRect(cx + f * 2 - 1, top + 6, 2, 2);
  g.fillRect(cx + f * 2 - 1, top + 11, 2, 2);

  // Rope strap and the brass lantern on the hip.
  g.strokeStyle = '#7a4a2a';
  g.lineWidth = 1.8;
  g.beginPath();
  g.moveTo(cx + f * 6, top + 1);
  g.lineTo(cx - f * 6, top + 11);
  g.stroke();
  const lx = cx - f * 6.5;
  const ly = top + 11 + (running ? Math.cos(stride * 2) * 0.8 : 0);
  g.fillStyle = 'rgba(255,214,120,0.22)';
  g.beginPath();
  g.arc(lx, ly + 3, 8, 0, TAU);
  g.fill();
  g.fillStyle = '#8c6424';
  g.fillRect(lx - 3, ly, 6, 7);
  g.fillStyle = '#ffe9a3';
  g.fillRect(lx - 1.6, ly + 1.8, 3.2, 3.6);

  // Deep hood: shadowed face with two bright eyes.
  const hy = y + 6.5 + breathe;
  g.fillStyle = '#f2b824';
  g.strokeStyle = INK;
  g.lineWidth = 1.6;
  g.beginPath();
  g.moveTo(cx - f * 9, hy + 6);
  g.quadraticCurveTo(cx - f * 13, hy - 8, cx - f * 1, hy - 10.5);
  g.quadraticCurveTo(cx + f * 10, hy - 9, cx + f * 9.5, hy + 2);
  g.quadraticCurveTo(cx + f * 8, hy + 8, cx, hy + 7.5);
  g.closePath();
  g.fill();
  g.stroke();
  g.fillStyle = '#1b1426';
  g.beginPath();
  g.ellipse(cx + f * 2.8, hy + 0.5, 5.6, 6, 0, 0, TAU);
  g.fill();
  g.fillStyle = '#fff1c4';
  const blink = t % 3.7 < 0.12 ? 0.6 : 2.2;
  g.fillRect(cx + f * 1.6 - 1, hy - 0.8, 1.8, blink);
  g.fillRect(cx + f * 5.2 - 1, hy - 0.8, 1.8, blink);

  // Striped scarf wrapped under the hood.
  g.lineCap = 'round';
  g.strokeStyle = INK;
  g.lineWidth = 6.4;
  g.beginPath();
  g.moveTo(cx - 6, y + 13.5 + breathe);
  g.lineTo(cx + 6, y + 13.5 + breathe);
  g.stroke();
  g.strokeStyle = '#2fb3ab';
  g.lineWidth = 4.4;
  g.stroke();
  g.fillStyle = '#146d72';
  g.fillRect(cx - 4, y + 11.5 + breathe, 2, 4);
  g.fillRect(cx + 2, y + 11.5 + breathe, 2, 4);

  // Front arm reaches along the line when swinging.
  if (anchor) {
    const dx = anchor.x - cx;
    const dy = anchor.y - shoulderY;
    const d = Math.sqrt(dx * dx + dy * dy) || 1;
    inked(cx + f * 3, shoulderY, cx + (dx / d) * 7 + f * 2, shoulderY + (dy / d) * 7, cx + (dx / d) * 13, shoulderY + (dy / d) * 13, 4.8, '#e0a51c');
    mitten(cx + (dx / d) * 14, shoulderY + (dy / d) * 14);
  } else {
    const hx = cx + f * 5 + swing;
    const armY = air ? shoulderY - (p.vy < 0 ? 4 : -4) : shoulderY + 9;
    inked(cx + f * 3, shoulderY, cx + f * 7 + swing * 0.5, shoulderY + 5, hx, armY, 4.8, '#e0a51c');
    mitten(hx, armY + 1);
  }
  g.restore();
  scarfTail(g);
}

// The loose tail of the scarf, striped, drawn over everything.
function scarfTail(g) {
  const INK = '#241a2e';
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(scarf[0], scarf[1]);
  for (let i = 2; i < 16; i += 2) g.lineTo(scarf[i], scarf[i + 1]);
  g.strokeStyle = INK;
  g.lineWidth = 5.6;
  g.stroke();
  g.strokeStyle = '#2fb3ab';
  g.lineWidth = 3.8;
  g.stroke();
  // Stripes as short separate segments: dashed strokes cost long frames on this GPU.
  g.lineCap = 'butt';
  g.strokeStyle = '#146d72';
  g.beginPath();
  for (let i = 2; i < 16; i += 4) {
    g.moveTo(scarf[i], scarf[i + 1]);
    g.lineTo((scarf[i] + scarf[i - 2]) / 2, (scarf[i + 1] + scarf[i - 1]) / 2);
  }
  g.stroke();
}

// Drifting pollen and petals, or a scrolling sheet of rain, in screen space.
const MOTES = 40;
const motes = new Float32Array(MOTES * 2);
for (let i = 0; i < motes.length; i++) motes[i] = Math.random() * 1600;
let lastCamX = 0;
let lastCamY = 0;
let rainX = 0;
let rainY = 0;

function weather(g, zi, t, dt) {
  let dx = view.camX - lastCamX;
  let dy = view.camY - lastCamY;
  lastCamX = view.camX;
  lastCamY = view.camY;
  if (Math.abs(dy) > 200) dx = dy = 0;
  if (zi === 2) {
    rainX = (((rainX - 130 * dt - dx) % 512) + 512) % 512;
    rainY = (((rainY + 900 * dt - dy) % 512) + 512) % 512;
    for (let x = rainX - 512; x < view.w; x += 512) {
      for (let y = rainY - 512; y < view.h; y += 512) g.drawImage(rainSheet.c, x, y, 512, 512);
    }
    return;
  }
  const w = view.w + 40;
  const h = view.h + 40;
  g.fillStyle = zi ? '#ff9db0' : '#fff6c8';
  for (let i = 0; i < MOTES; i++) {
    const j = i * 2;
    const vx = zi ? -34 - (i % 5) * 6 : Math.sin(t * 0.7 + i) * 16;
    const vy = zi ? 30 + (i % 4) * 9 : -10 - (i % 3) * 5;
    motes[j] = (((motes[j] + vx * dt - dx) % w) + w) % w;
    motes[j + 1] = (((motes[j + 1] + vy * dt - dy) % h) + h) % h;
    g.globalAlpha = 0.45 + 0.35 * Math.sin(t * 2 + i);
    const s = zi ? 4 : 2.5;
    g.fillRect(motes[j] - 20, motes[j + 1] - 20, s, zi ? s * (0.35 + Math.abs(Math.sin(t * 3 + i)) * 0.65) : s);
  }
  g.globalAlpha = 1;
}

function flame(g, x, y, t, seed) {
  for (let i = 0; i < 3; i++) {
    const s = 1 - i * 0.28;
    const lick = Math.sin(t * 11 + i * 2 + seed) * 3 * s;
    g.fillStyle = i === 0 ? '#ff6a2a' : i === 1 ? '#ffac33' : '#ffee9a';
    g.beginPath();
    g.moveTo(x - 9 * s, y);
    g.quadraticCurveTo(x - 8 * s, y - 12 * s, x + lick, y - (24 + Math.sin(t * 17 + seed) * 4) * s);
    g.quadraticCurveTo(x + 8 * s, y - 12 * s, x + 9 * s, y);
    g.fill();
  }
}

// The camera holds its height through ordinary hops and follows real climbs.
let focusY = 0;
let climbLatch = false;  // a climb was being drawn last frame
let ropeSeen = -1;
let ropeAge = 0;
let lastAnchor = null;   // where the rope was last attached, for the reel-in
let retract = null;      // a line flying back to the hand after a release
const THROW_TIME = 0.1;  // seconds for the hook to fly out to the ring
const RETRACT_TIME = 0.36;
const RN = 22;                       // points along the reeling rope
let rpts = new Float32Array((RN + 1) * 2);
let rprev = new Float32Array((RN + 1) * 2);
let rprev2 = new Float32Array((RN + 1) * 2);
let rtrail = [];                     // where the hook has just been, for its streak

// Where the line is during a reel-in: the hook waits a beat, whips away from the ring along a bowed path,
// gathers speed, then swings into the hand and settles. Returns null once it is over.
function retractPose(r, hx, hy, dt) {
  r.age += dt;
  const u = r.age / RETRACT_TIME;
  if (u >= 1) return null;
  let e;
  if (u < 0.1) e = 0;                                   // the line goes slack as the hook comes off the ring
  else if (u < 0.82) e = Math.pow((u - 0.1) / 0.72, 2.1) * 0.985;
  else e = 0.985 + 0.015 * ((u - 0.82) / 0.18);
  let tx = r.x + (hx - r.x) * e;
  let ty = r.y + (hy - r.y) * e;
  const dx = hx - r.x, dy = hy - r.y;
  const L = Math.max(1, Math.hypot(dx, dy));
  const nx = -dy / L, ny = dx / L;
  // The path bows to one side, so the line sweeps back in a curve instead of a straight pull.
  const bow = Math.sin(Math.PI * e) * Math.min(46, L * 0.16) * r.side;
  tx += nx * bow;
  ty += ny * bow;
  // At the end the hook swings around the hand and settles.
  if (u > 0.82) {
    const k = (u - 0.82) / 0.18;
    const sw = Math.sin(k * 17) * 9 * (1 - k) * (1 - k);
    tx += nx * sw;
    ty += ny * sw + Math.sin(k * 9) * 3 * (1 - k);
  }
  return { u, e, tx, ty, nx, ny, L };
}

function drawRetract(g, r, pose, hx, hy, face, t, dt) {
  const { u, e, tx, ty, nx, ny } = pose;
  const age = r.age;
  const start = Math.min(1, age / 0.05);
  // Shape of the line: a wave runs from the hook back toward the hand and dies out; the slack sags and piles up near the end.
  const decay = Math.pow(1 - Math.min(1, u * 1.05), 0.9);
  const A = (24 * decay + 12 * e * e * e) * start;
  const sag = 16 * (1 - e) * start;
  const slackPile = e > 0.7 ? (e - 0.7) / 0.3 : 0;
  rprev2.set(rprev);
  rprev.set(rpts);
  for (let i = 0; i <= RN; i++) {
    const sN = i / RN;
    const bell = Math.sin(Math.PI * sN);
    const wv = Math.sin(15 * sN - 46 * age) * 0.8 + Math.sin(31 * sN - 83 * age + 1.3) * 0.25;
    const off = A * bell * wv + r.side * 10 * (1 - e) * bell;
    // Extra rope that has nowhere to go curls in loops by the hand.
    const loop = slackPile * 11 * Math.sin(Math.PI * sN * 3.2 + age * 20) * (1 - sN) * (1 - sN);
    rpts[i * 2] = hx + (tx - hx) * sN + nx * (off + loop);
    rpts[i * 2 + 1] = hy + (ty - hy) * sN + ny * (off + loop) + sag * bell;
  }
  const fade = u > 0.9 ? 1 - (u - 0.9) / 0.1 : 1;
  const trace = (pts, from = 0) => {
    g.beginPath();
    g.moveTo(pts[from * 2], pts[from * 2 + 1]);
    for (let i = from + 1; i < RN; i++) g.quadraticCurveTo(pts[i * 2], pts[i * 2 + 1], (pts[i * 2] + pts[(i + 1) * 2]) / 2, (pts[i * 2 + 1] + pts[(i + 1) * 2 + 1]) / 2);
    g.lineTo(pts[RN * 2], pts[RN * 2 + 1]);
  };
  g.lineCap = 'round';
  g.lineJoin = 'round';
  // Motion blur: faint copies of where the line was a frame or two ago.
  if (u > 0.08 && u < 0.85) {
    g.strokeStyle = '#f3d79a';
    g.lineWidth = 6.5;
    g.globalAlpha = 0.1 * fade;
    trace(rprev2);
    g.stroke();
    g.globalAlpha = 0.17 * fade;
    trace(rprev);
    g.stroke();
  }
  // Soft shadow under the line, then the dark core, then the braid on top.
  g.globalAlpha = 0.18 * fade;
  g.strokeStyle = '#1b1020';
  g.lineWidth = 5.4;
  trace(rpts);
  g.stroke();
  g.globalAlpha = fade;
  g.strokeStyle = '#3d2b1f';
  g.lineWidth = 3.8;
  trace(rpts);
  g.stroke();
  g.strokeStyle = '#f3d79a';
  g.lineWidth = 1.9;
  // The braid dashes stream toward the hand, like the line is being hauled in.
  g.setLineDash(BRAID);
  g.lineDashOffset = age * 120;
  trace(rpts);
  g.stroke();
  g.lineDashOffset = 0;
  g.setLineDash(SOLID);
  // A glint running along the line as it goes taut.
  const gi = Math.floor((1 - Math.min(1, u * 1.4)) * RN);
  if (u > 0.1 && u < 0.7) {
    g.fillStyle = 'rgba(255,252,230,0.85)';
    g.beginPath();
    g.arc(rpts[gi * 2], rpts[gi * 2 + 1], 1.8, 0, TAU);
    g.fill();
  }
  g.globalAlpha = 1;

  // The hook: tumbling a little as it flies, with a bright streak behind it.
  rtrail.push(tx, ty);
  if (rtrail.length > 12) rtrail.splice(0, 2);
  if (rtrail.length >= 4 && u > 0.1 && u < 0.88) {
    const x0 = rtrail[0], y0 = rtrail[1];
    const grd = g.createLinearGradient(x0, y0, tx, ty);
    grd.addColorStop(0, 'rgba(255,240,190,0)');
    grd.addColorStop(1, 'rgba(255,248,215,0.75)');
    g.strokeStyle = grd;
    g.lineWidth = 3.2;
    g.beginPath();
    g.moveTo(x0, y0);
    g.lineTo(tx, ty);
    g.stroke();
  }
  const prevX = rpts[(RN - 1) * 2];
  const prevY = rpts[(RN - 1) * 2 + 1];
  const spin = u < 0.82 ? Math.sin(age * 38) * 0.7 * (1 - e * 0.6) : 0.35 * Math.sin((u - 0.82) * 60) * (1 - u);
  hookTip(g, tx, ty, Math.atan2(ty - prevY, tx - prevX) + spin, fade, 1.3);
  // A twinkle on the steel while it is moving fast.
  if (u > 0.2 && u < 0.8 && Math.floor(age * 60) % 3 === 0) {
    g.strokeStyle = 'rgba(255,255,255,0.9)';
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(tx - 6, ty);
    g.lineTo(tx + 6, ty);
    g.moveTo(tx, ty - 6);
    g.lineTo(tx, ty + 6);
    g.stroke();
  }
  // Fibres shaken off the line as it whips.
  if (u > 0.1 && u < 0.8 && Math.random() < 0.5) {
    const k = 3 + Math.floor(Math.random() * (RN - 6));
    emit(rpts[k * 2], rpts[k * 2 + 1], 1, '#e9cf98', 36, 160, 1.8);
  }
  // Caught: a pop of light at the hand, and what is left of the line coils up there.
  if (!r.popped && u >= 0.82) {
    r.popped = true;
    emit(hx, hy, 8, '#fff6c2', 130, 240, 2.6);
  }
  if (u > 0.82) {
    const k = (u - 0.82) / 0.18;
    g.strokeStyle = `rgba(255,246,200,${0.8 * (1 - k)})`;
    g.lineWidth = 2 * (1 - k) + 0.5;
    g.beginPath();
    g.arc(hx, hy, 5 + k * 15, 0, TAU);
    g.stroke();
    g.globalAlpha = Math.max(0, 1 - k * 1.1);
    for (let c = 0; c < 2; c++) {
      g.strokeStyle = '#3d2b1f';
      g.lineWidth = 3.2;
      g.beginPath();
      g.ellipse(hx - face * (9 + c * 2), hy + 11 + c * 1.6, 6.5 - c, 3.8, -0.25 * face, 0, TAU);
      g.stroke();
      g.strokeStyle = '#f3d79a';
      g.lineWidth = 1.4;
      g.setLineDash(BRAID);
      g.beginPath();
      g.ellipse(hx - face * (9 + c * 2), hy + 11 + c * 1.6, 6.5 - c, 3.8, -0.25 * face, 0, TAU);
      g.stroke();
      g.setLineDash(SOLID);
    }
    g.globalAlpha = 1;
  }
}

// One stretch of rope: dark core with a pale braid on top, bending through (cx, cy).
function ropeStroke(g, hx, hy, tx, ty, cx, cy, alpha = 1) {
  g.globalAlpha = alpha;
  g.strokeStyle = '#3d2b1f';
  g.lineWidth = 3.6;
  g.beginPath();
  g.moveTo(tx, ty);
  g.quadraticCurveTo(cx, cy, hx, hy);
  g.stroke();
  g.strokeStyle = '#f3d79a';
  g.lineWidth = 1.8;
  g.setLineDash(BRAID);
  g.stroke();
  g.setLineDash(SOLID);
  g.globalAlpha = 1;
}

// The little steel hook at the end of the line, turned along the line.
function hookTip(g, x, y, ang, alpha = 1, scale = 1) {
  g.save();
  g.globalAlpha = alpha;
  g.translate(x, y);
  g.rotate(ang);
  g.scale(scale, scale);
  g.strokeStyle = '#cfd6e8';
  g.lineWidth = 2.6;
  g.beginPath();
  g.arc(2, 0, 5.5, -2.5, 2.5, true);
  g.stroke();
  g.fillStyle = '#eef2ff';
  g.beginPath();
  g.arc(-3, 0, 2, 0, TAU);
  g.fill();
  g.restore();
}

function campLife(g, q, t) {
  if (q.summit) {
    const x = q.x + q.w / 2;
    const y = q.y - 143;
    const a = t * 0.9;
    // Two soft arms swinging round; the cosine squeezes each arm as it turns toward or away from you.
    g.globalAlpha = 0.85 + 0.15 * Math.sin(t * 3);
    for (let side = 0; side < 2; side++) {
      const sx = Math.cos(a + side * Math.PI);
      if (Math.abs(sx) < 0.03) continue;
      g.save();
      g.translate(x, y);
      g.scale(sx, 1);
      g.drawImage(beam.c, 0, -beam.h / 2, beam.w, beam.h);
      g.restore();
    }
    g.globalAlpha = 1;
    return;
  }
  const fx = q.x + q.w * 0.56;
  g.fillStyle = 'rgba(255,150,60,0.14)';
  g.beginPath();
  g.arc(fx, q.y - 10, 44 + Math.sin(t * 9) * 3, 0, TAU);
  g.fill();
  flame(g, fx, q.y - 5, t, q.x);
  // Embers rising.
  g.fillStyle = '#ffcf6a';
  for (let i = 0; i < 5; i++) {
    const u = (t * 0.6 + i * 0.2) % 1;
    g.fillRect(fx + Math.sin(t * 2 + i * 7) * 9 * u, q.y - 20 - u * 46, 2.2 * (1 - u) + 0.5, 2.2 * (1 - u) + 0.5);
  }
  // Waving pennant.
  const px = q.x + q.w * 0.82 + 5;
  const py = q.y - 67;
  g.fillStyle = '#ffd166';
  g.beginPath();
  g.moveTo(px, py);
  for (let i = 1; i <= 4; i++) g.lineTo(px + i * 9, py + i * 2.4 + Math.sin(t * 6 - i) * 2.6);
  for (let i = 3; i >= 0; i--) g.lineTo(px + i * 9, py + 18 - i * 2 + Math.sin(t * 6 - i) * 2.6);
  g.fill();
}

// ---------- Rivals and embers ----------
// Each rival's own colouring of the hero sheet. Two things cost long frames with several rivals on screen:
// drawing from a canvas that was painted with blend modes, and 'high' quality smoothing of any source that is
// not a plain image. So the colouring is done once at 3/4 size (smoothed then), frozen into a bitmap, and
// drawn with cheap smoothing; the plain sheet stands in for the few frames before the bitmap is ready.
const RIVAL_SCALE = 0.75;
const RIVAL_CELL = CELL * RIVAL_SCALE;
const rivalSheets = new Map();
function tinted(color) {
  const have = rivalSheets.get(color);
  if (have) return have.bitmap || sheet;
  const entry = { bitmap: null };
  rivalSheets.set(color, entry);
  const c = document.createElement('canvas');
  c.width = Math.round(sheet.naturalWidth * RIVAL_SCALE);
  c.height = Math.round(sheet.naturalHeight * RIVAL_SCALE);
  const g = c.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.drawImage(sheet, 0, 0, c.width, c.height);
  // Take the rival's hue and colour over the whole sprite but keep its light and shade, then give back its outline.
  g.globalCompositeOperation = 'color';
  g.globalAlpha = 0.92;
  g.fillStyle = color;
  g.fillRect(0, 0, c.width, c.height);
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'destination-in';
  g.drawImage(sheet, 0, 0, c.width, c.height);
  g.globalCompositeOperation = 'source-over';
  if (typeof createImageBitmap === 'function') createImageBitmap(c).then((b) => { entry.bitmap = b; }).catch(() => { entry.bitmap = c; });
  else entry.bitmap = c;
  return sheet;
}

let emberImg = null;
function emberSprite() {
  if (emberImg) return emberImg;
  const c = document.createElement('canvas');
  c.width = c.height = 48;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(24, 24, 1, 24, 24, 23);
  grd.addColorStop(0, 'rgba(255,250,220,1)');
  grd.addColorStop(0.28, 'rgba(255,196,86,0.95)');
  grd.addColorStop(0.6, 'rgba(255,128,40,0.35)');
  grd.addColorStop(1, 'rgba(255,100,20,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 48, 48);
  emberImg = c;
  return c;
}

function drawRival(g, r, alpha, t, dt) {
  const p = r.p;
  const x = p.px + (p.x - p.px) * alpha;
  const y = p.py + (p.y - p.py) * alpha;
  const cx = x + CFG.w / 2;
  const feet = y + CFG.h;
  const f = r.facing;
  const air = p.ground < 0;
  const running = !air && Math.abs(p.vx) > 30;
  if (running) r.stride = (r.stride || 0) + dt * Math.abs(p.vx) * 0.058;
  const color = r.persona.color;
  if (!air) {
    g.fillStyle = 'rgba(20,10,30,0.3)';
    g.beginPath();
    g.ellipse(cx, feet + 1, 13, 3, 0, 0, TAU);
    g.fill();
  }
  const anchor = p.rope >= 0 ? r.world.anchors[p.rope] : null;
  if (anchor) {
    const hx = cx;
    const hy = y + 15;
    ropeStroke(g, hx, hy, anchor.x, anchor.y, (hx + anchor.x) / 2, (hy + anchor.y) / 2 + 3, 0.85);
  }
  if (sheetReady) {
    const img = tinted(color);
    let cell = 8;
    if (anchor) cell = 11;
    else if (air) cell = p.vy < 0 ? 9 : 10;
    else if (running) cell = Math.floor((((r.stride || 0) / TAU) % 1) * 8 + 8) % 8;
    const sz = CELL * HERO_S;
    g.save();
    g.translate(cx, feet);
    g.scale(f, 1);
    g.imageSmoothingQuality = 'low';
    const cr = img === sheet ? CELL : RIVAL_CELL;
    g.drawImage(img, (cell % 5) * cr, Math.floor(cell / 5) * cr, cr, cr, -HERO_OX * HERO_S, -HERO_OY * HERO_S, sz, sz);
    if (anchor) {
      const shx = (SHOULDER_X - HERO_OX) * HERO_S;
      const shy = (SHOULDER_Y - HERO_OY) * HERO_S;
      g.translate(shx, shy);
      g.rotate(Math.atan2(anchor.y - (feet + shy), (anchor.x - cx) * f - shx));
      g.drawImage(img, 2 * cr, 2 * cr, cr, cr, -SHOULDER_X * HERO_S, -SHOULDER_Y * HERO_S, sz, sz);
    }
    g.restore();
  } else {
    g.fillStyle = color;
    g.fillRect(x + 3, y + 11, 16, 23);
  }
  // A name over the head, and stars when they are stunned.
  g.font = '700 13px system-ui, sans-serif';
  g.textAlign = 'center';
  g.fillStyle = 'rgba(20,12,40,0.7)';
  g.fillText(r.persona.name, cx + 1, y - 9);
  g.fillStyle = color;
  g.fillText(r.persona.name, cx, y - 10);
  if (p.stun > 0) {
    g.fillStyle = '#fff2a8';
    for (let i = 0; i < 3; i++) {
      const a = t * 9 + i * 2.1;
      g.fillRect(cx + Math.cos(a) * 11 - 1.5, y + 2 + Math.sin(a) * 4 - 1.5, 3, 3);
    }
  }
}

// Your best run, as a pale see-through climber in the pose its speed suggests.
let ghostFace = 1;
let ghostStride = 0;
function drawGhost(g, gh, t) {
  const cx = gh.x + CFG.w / 2;
  const feet = gh.y + CFG.h;
  if (Math.abs(gh.vx) > 20) ghostFace = gh.vx > 0 ? 1 : -1;
  if (!sheetReady) {
    g.globalAlpha = 0.35;
    g.fillStyle = '#cfefff';
    g.fillRect(gh.x + 3, gh.y + 11, 16, 23);
    g.globalAlpha = 1;
    return;
  }
  const img = tinted('#bfe9ff');
  let cell = 8;
  if (gh.vy < -80) cell = 9;
  else if (gh.vy > 120) cell = 10;
  else if (Math.abs(gh.vx) > 40) { ghostStride += Math.abs(gh.vx) * 0.001; cell = Math.floor(((ghostStride / TAU) % 1) * 8 + 8) % 8; }
  const cr = img === sheet ? CELL : RIVAL_CELL;
  const sz = CELL * HERO_S;
  g.save();
  g.globalAlpha = 0.38 + Math.sin(t * 3) * 0.05;
  g.translate(cx, feet);
  g.scale(ghostFace, 1);
  g.imageSmoothingQuality = 'low';
  g.drawImage(img, (cell % 5) * cr, Math.floor(cell / 5) * cr, cr, cr, -HERO_OX * HERO_S, -HERO_OY * HERO_S, sz, sz);
  g.restore();
}

function drawRacers(g, race, alpha, t, dt, top, bot) {
  const img = emberSprite();
  for (let i = 0; i < race.embers.length; i++) {
    const e = race.embers[i];
    if (e.by !== -2 || e.y < top || e.y > bot) continue;
    const bob = Math.sin(t * 3.2 + i) * 3;
    const s = e.gold ? 40 : 28;
    g.globalAlpha = 0.9 + Math.sin(t * 6 + i * 1.7) * 0.1;
    g.drawImage(img, e.x - s / 2, e.y + bob - s / 2, s, s);
    if (e.gold) {
      g.fillStyle = '#fff6c9';
      g.fillRect(e.x - 1.5, e.y + bob - 1.5, 3, 3);
    }
  }
  g.globalAlpha = 1;
  for (const r of race.racers) {
    const y = r.p.y;
    if (y < top - 60 || y > bot + 60) continue;
    drawRival(g, r, alpha, t, dt);
  }
}

export function drawWorld(world, level, alpha, dt, ghost, shake, showSigns, race = null) {
  const g = ctx;
  const p = world.player;
  const k = view.k;
  const px = p.px + (p.x - p.px) * alpha;
  const py = p.py + (p.y - p.py) * alpha;
  const t = world.clock;

  const camX = view.camX + (shake ? (Math.random() - 0.5) * shake : 0);
  const camY = view.camY + (shake ? (Math.random() - 0.5) * shake : 0);

  g.setTransform(1, 0, 0, 1, 0, 0);
  const zf = zoneAt(camY + view.h / 2);
  const z0 = Math.min(2, Math.floor(zf));
  const mix = zf - z0;
  g.drawImage(skies[z0], 0, 0, canvas.width, canvas.height);
  if (mix > 0.01 && z0 < 2) {
    g.globalAlpha = mix;
    g.drawImage(skies[z0 + 1], 0, 0, canvas.width, canvas.height);
    g.globalAlpha = 1;
  }
  const zi = Math.round(zf);
  if (zf > 1.4) {
    g.globalAlpha = Math.min(1, (zf - 1.4) * 2);
    const side = 512 * k;
    const off = ((-camY * 0.04 * k) % side + side) % side;
    for (let x = 0; x < canvas.width; x += side) {
      for (let y = off - side; y < canvas.height * 0.75; y += side) g.drawImage(stars.c, x, y);
    }
    g.globalAlpha = 1;
  }
  const sun = suns[zi];
  const sunX = (view.w * 0.74 - (camX - 500) * 0.04 - sun.w / 2) * k;
  const sunY = (view.h * (zi === 1 ? 0.62 : 0.24) - sun.h / 2) * k;
  g.drawImage(sun.c, sunX, sunY, sun.w * k, sun.h * k);

  // Distant isles and clouds, at a fraction of camera speed.
  for (const s of scenery) {
    const img = (s.cloud ? clouds : far)[zi][s.v];
    const sx = s.x - camX * s.depth;
    let sy = s.y * s.depth - camY * s.depth + view.h * 0.3;
    // In the endless climb the backdrop repeats so it never runs out.
    if (endlessView) {
      const period = 9900 * s.depth;
      sy = ((((sy + 400) % period) + period) % period) - 400;
    }
    const sw = img.w * s.size;
    const sh = img.h * s.size;
    if (sy < -sh || sy > view.h || sx < -sw || sx > view.w) continue;
    g.globalAlpha = s.cloud ? (zi === 2 ? 0.5 : 0.75) : s.depth > 0.3 ? 0.62 : 0.42;
    g.drawImage(img.c, sx * k, sy * k, sw * k, sh * k);
  }
  g.globalAlpha = 1;

  g.setTransform(k, 0, 0, k, -camX * k, -camY * k);
  const top = camY - 120;
  const bot = camY + view.h + 120;

  // Wind: streaks that show a gust half a second before it lands, longer and faster the harder it blows,
  // and flecks of leaf and dust carried along in the strong ones.
  windNow = 0;
  for (const w of world.winds) {
    if (w.y > bot || w.y + w.h < top) continue;
    const sNow = windStrength(world, w);
    if (px + CFG.w > w.x && px < w.x + w.w && py + CFG.h > w.y && py < w.y + w.h) windNow += w.force * sNow;
    const s = windStrength(world, w, 0.5);
    const a = Math.abs(s);
    const dir = (w.force > 0 ? 1 : -1) * (s < 0 ? -1 : 1);
    const n = 3 + Math.round(Math.min(1.8, a) * 20);
    const speed = dir * (140 + a * 760);
    g.fillStyle = `rgba(255,255,255,${(0.16 + Math.min(1, a) * 0.42).toFixed(2)})`;
    for (let i = 0; i < n; i++) {
      const lane = (i * 89) % w.h;
      let x = (i * 137.5 + t * speed * (0.55 + (i % 5) * 0.14)) % w.w;
      if (x < 0) x += w.w;
      const len = 16 + a * 64 * (0.4 + ((i * 53) % 7) / 7);
      const y = w.y + lane + Math.sin(t * 1.7 + i * 2.1) * 7 * a;
      g.fillRect(w.x + x - (dir > 0 ? len : 0), y, len, 2);
    }
    if (a > 0.45) {
      g.fillStyle = a > 1 ? 'rgba(214,232,150,0.8)' : 'rgba(255,248,226,0.7)';
      const m = Math.round(a * 7);
      for (let i = 0; i < m; i++) {
        let x = (i * 211.3 + t * speed * (0.8 + (i % 3) * 0.2)) % w.w;
        if (x < 0) x += w.w;
        const y = w.y + ((i * 131) % w.h) + Math.sin(t * 5 + i * 1.3) * 14 * a;
        g.fillRect(w.x + x, y, 3, 3);
      }
    }
  }

  for (const s of level.signs) {
    if (!showSigns) break;
    if (s.y < top || s.y > bot) continue;
    g.font = 'bold 17px system-ui, sans-serif';
    g.textAlign = 'center';
    let str = touchSigns && s.touch ? s.touch : s.text;
    if (tapSigns) str = tapWords(str);
    if (s.twFor !== str) { s.tw = g.measureText(str).width; s.twFor = str; }
    const tw = s.tw;
    g.fillStyle = 'rgba(25,18,45,0.72)';
    g.fillRect(s.x - tw / 2 - 12, s.y - 20, tw + 24, 30);
    g.fillStyle = '#fff';
    g.fillText(str, s.x, s.y);
  }

  // New endless isles are painted as soon as they exist, well above the screen.
  // One a frame, so a burst of new isles never lands in a single frame.
  if (sprites.length < world.platforms.length) {
    const i = sprites.length;
    sprites[i] = isleSprite(world.platforms[i], i, k);
  }
  for (let i = 0; i < world.platforms.length; i++) {
    const q = world.platforms[i];
    if (q.y - ISLE_PAD_TOP - 160 > bot || q.y + ISLE_PAD_BOTTOM + 120 < top) {
      // Free the paintwork of isles the endless climb has left far behind.
      if (endlessView && sprites[i] && q.y - camY > view.h + 2600) sprites[i] = null;
      continue;
    }
    if (q.gone && q.fall > 1.4) continue;
    let ox = -q.dx * (1 - alpha);
    let oy = -q.dy * (1 - alpha);
    if (q.gone) {
      oy += q.fall * q.fall * 700;
      g.globalAlpha = Math.max(0, 1 - q.fall / 1.4);
    } else if (q.kind === 'crumble' && q.timer > 0) {
      ox += Math.sin(q.timer * 90) * 2.5;
    }
    const s = sprites[i] || (sprites[i] = isleSprite(q, i, k));
    g.drawImage(s.c, q.x - ISLE_PAD_X + ox, q.y - ISLE_PAD_TOP + oy, s.w, s.h);
    g.globalAlpha = 1;
    if (camps[i]) {
      g.drawImage(camps[i].c, q.x - 20, q.y - 240, camps[i].w, camps[i].h);
      campLife(g, q, t);
    }
  }

  for (let i = 0; i < world.hazards.length; i++) {
    const z = world.hazards[i];
    if (z.y > bot || z.y < top) continue;
    const th = thorns[i] || (thorns[i] = thornSprite(z.w, z.h, k));
    g.drawImage(th.c, z.x - 8, z.y - 20, th.w, th.h);
  }

  // Anchors.
  for (let i = 0; i < world.anchors.length; i++) {
    const a = world.anchors[i];
    if (a.y > bot || a.y < top) continue;
    let y = a.y;
    if (a.broken) {
      if (a.fall > 1) continue;
      y += a.fall * a.fall * 800;
      g.globalAlpha = 1 - a.fall;
    }
    let x = a.x - (a.dx || 0) * (1 - alpha);
    y -= (a.dy || 0) * (1 - alpha);
    if (a.timer > 0 && !a.broken) x += Math.sin(a.timer * 80) * 2;
    g.drawImage(ring.c, x - 28, y - 28, 56, 56);
    if (a.kind !== 'ring') {
      g.fillStyle = a.kind === 'break' ? '#ff7a59' : '#b9f2ff';
      g.beginPath();
      g.arc(x, y, 5, 0, TAU);
      g.fill();
    }
    g.globalAlpha = 1;
  }
  if (world.target >= 0 && !world.finished) {
    const a = world.anchors[world.target];
    g.strokeStyle = '#fff';
    g.lineWidth = 2.5;
    const r = 19 + Math.sin(t * 8) * 2;
    for (let i = 0; i < 4; i++) {
      const s = t * 2 + (i * TAU) / 4;
      g.beginPath();
      g.arc(a.x, a.y, r, s, s + 0.8);
      g.stroke();
    }
  }

  // Falling rock and its warning.
  for (const d of world.droppers) {
    const left = d.period - d.t;
    if (left < 0.7 && Math.abs(d.y + 560 - py) < 900) {
      const wy = Math.max(d.y, camY + 40);
      g.fillStyle = Math.floor(t * 10) % 2 ? '#ffdf5d' : '#ff6b5e';
      g.beginPath();
      g.moveTo(d.x, wy - 16);
      g.lineTo(d.x - 15, wy + 12);
      g.lineTo(d.x + 15, wy + 12);
      g.fill();
      g.fillStyle = '#2b2140';
      g.fillRect(d.x - 2, wy - 6, 4, 10);
      g.fillRect(d.x - 2, wy + 6, 4, 4);
    }
  }
  for (const r of world.rocks) if (r.on) g.drawImage(rock.c, r.x - 20, r.y - 20, 40, 40);

  if (ghost) drawGhost(g, ghost, t);

  if (race) drawRacers(g, race, alpha, t, dt, top, bot);

  const anchor = p.rope >= 0 ? world.anchors[p.rope] : null;
  // Climbing a ledge: the hands go to the lip of the isle being climbed.
  let lip = null;
  if (p.climb) {
    const cq = world.platforms[p.climb.i];
    lip = { x: (p.climb.inward > 0 ? cq.x + 2 : cq.x + cq.w - 2) - cq.dx * (1 - alpha), y: cq.y + 1 - cq.dy * (1 - alpha) };
    climbLatch = true;
  } else if (climbLatch) { climbLatch = false; climbEnd = true; }
  if (p.rope !== ropeSeen) {
    // A new line, or a line let go: the next frames throw it out or reel it back in.
    // A respawn or teleport drops the line far from the hand; only a real release is reeled in.
    const near = lastAnchor && Math.hypot(lastAnchor.x - (px + CFG.w / 2), lastAnchor.y - (py + 15)) < CFG.ropeRange * 1.6;
    if (p.rope < 0 && ropeSeen >= 0 && near) { retract = { x: lastAnchor.x, y: lastAnchor.y, age: 0, side: Math.random() < 0.5 ? -1 : 1, popped: false }; rtrail = []; rpts.fill(0); rprev.fill(0); rprev2.fill(0); }
    else if (p.rope >= 0) retract = null;
    ropeSeen = p.rope;
    ropeAge = 0;
  }
  ropeAge += dt;
  if (anchor) lastAnchor = { x: anchor.x, y: anchor.y };
  const hx = px + CFG.w / 2;
  const hy = py + 15;
  // While the line reels in, the front arm follows the hook home.
  const pose = !anchor && retract ? retractPose(retract, hx, hy, dt) : null;
  if (!anchor && retract && !pose) retract = null;
  const armAt = pose && pose.u < 0.84 ? { x: pose.tx, y: pose.ty } : null;
  if (p.safe <= 0 || p.stun <= 0 || Math.floor(t * 20) % 2) drawHero(g, px, py, p, t, dt, anchor || armAt, !anchor, lip);
  if (anchor) {
    const d = Math.hypot(hx - anchor.x, hy - anchor.y);
    // Throw: the hook flies out fast, the line rippling behind it; on arrival it clinks home and the rope twangs taut.
    const fly = Math.min(1, ropeAge / THROW_TIME);
    const out = 1 - (1 - fly) * (1 - fly);
    const tipX = hx + (anchor.x - hx) * out;
    const tipY = hy + (anchor.y - hy) * out;
    const len = Math.max(1, Math.hypot(tipX - hx, tipY - hy));
    const nx = -(tipY - hy) / len;
    const ny = (tipX - hx) / len;
    const landed = Math.max(0, ropeAge - THROW_TIME);
    const ripple = (1 - fly) * 16 * Math.sin(ropeAge * 90) + 7 * Math.exp(-landed * 10) * Math.sin(landed * 60) * (landed > 0 ? 1 : 0);
    const sag = Math.max(0, p.len - d) * 0.5 * fly;
    const mx = (tipX + hx) / 2 + nx * ripple;
    const my = (tipY + hy) / 2 + sag + ny * ripple;
    ropeStroke(g, hx, hy, tipX, tipY, mx, my);
    hookTip(g, tipX, tipY, Math.atan2(tipY - my, tipX - mx) + Math.PI);
    // Latch: a ring of light and a few sparks where the hook bites.
    if (landed > 0 && landed < 0.32) {
      const u = landed / 0.32;
      g.strokeStyle = `rgba(255,243,176,${0.8 * (1 - u)})`;
      g.lineWidth = 2.4 * (1 - u) + 0.6;
      g.beginPath();
      g.arc(anchor.x, anchor.y, 9 + u * 26, 0, TAU);
      g.stroke();
      g.strokeStyle = `rgba(255,255,255,${0.9 * (1 - u)})`;
      g.lineWidth = 1.6;
      g.beginPath();
      for (let k = 0; k < 7; k++) {
        const a = k * 0.9 + 0.3;
        g.moveTo(anchor.x + Math.cos(a) * (8 + u * 18), anchor.y + Math.sin(a) * (8 + u * 18));
        g.lineTo(anchor.x + Math.cos(a) * (12 + u * 34), anchor.y + Math.sin(a) * (12 + u * 34));
      }
      g.stroke();
    }
  } else if (pose) {
    drawRetract(g, retract, pose, hx, hy, p.face, t, dt);
  }

  for (const q of particles) {
    if (q.life <= 0) continue;
    q.life -= dt;
    q.vy += q.g * dt;
    q.x += q.vx * dt;
    q.y += q.vy * dt;
    g.globalAlpha = Math.max(0, Math.min(1, (q.life / q.max) * 1.6));
    g.fillStyle = q.color;
    g.fillRect(q.x - q.size / 2, q.y - q.size / 2, q.size, q.size);
  }
  g.globalAlpha = 1;

  const storm = world.storm;
  if (storm.active && storm.y < bot) {
    const off = (t * 34) % 512;
    for (let x = Math.floor((camX - 512) / 512) * 512 + off; x < camX + view.w + 40; x += 512) {
      g.drawImage(stormTile.c, x, storm.y - 40, 513, 150);
    }
    g.fillStyle = '#2d2750';
    g.fillRect(camX - 20, storm.y + 108, view.w + 40, Math.max(0, bot - storm.y));
    if ((t % 3.7) < 0.09) {
      g.strokeStyle = '#fff6c2';
      g.lineWidth = 3;
      const bx = camX + ((Math.floor(t / 3.7) * 389) % view.w);
      g.beginPath();
      g.moveTo(bx, storm.y + 30);
      g.lineTo(bx - 18, storm.y + 75);
      g.lineTo(bx + 6, storm.y + 80);
      g.lineTo(bx - 14, storm.y + 140);
      g.stroke();
    }
  }
  g.setTransform(k, 0, 0, k, 0, 0);
  weather(g, zi, t, dt);
  g.setTransform(1, 0, 0, 1, 0, 0);
}

export function updateCamera(world, alpha, dt, snap) {
  const p = world.player;
  const px = p.px + (p.x - p.px) * alpha;
  const py = p.py + (p.y - p.py) * alpha;
  if (snap || p.ground >= 0 || p.rope >= 0) focusY = py;
  else if (py < focusY - 125) focusY = py + 125;
  else if (py > focusY) focusY = py;
  // Look upward: the climber sits in the lower part of the screen.
  let tx = px + CFG.w / 2 - view.w / 2 + p.vx * 0.14;
  const ty = focusY - view.h * 0.6 + Math.max(0, Math.min(150, (p.vy - 350) * 0.3));
  if (view.w >= WORLD_W + 120) tx = (WORLD_W - view.w) / 2;
  else tx = Math.max(-60, Math.min(WORLD_W + 60 - view.w, tx));
  if (snap) { view.camX = tx; view.camY = ty; return; }
  view.camX += (tx - view.camX) * (1 - Math.exp(-6 * dt));
  // Falling needs a quicker camera than climbing.
  view.camY += (ty - view.camY) * (1 - Math.exp(-(ty > view.camY ? 11 : 6.5) * dt));
}
