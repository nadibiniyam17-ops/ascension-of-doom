import {skyLight} from './routes.js';
import {stormFront} from './tempest.js';
import {freight,crate} from './vault.js';
import {valley,pilgrim} from './ink.js';
// Canvas 2D drawing. Anything with gradients or many paths is drawn once into an
// offscreen sprite; a frame is mostly drawImage and a handful of shapes.
import { CFG, CLIMB_KEYS, windStrength, WORLD_W } from './sim.js';
import {
  ISLE_PAD_X, ISLE_PAD_TOP, ISLE_PAD_BOTTOM,
  isleSprite,
  ringSprite, rockSprite, thornSprite, campSprite, rainSprite, beamSprite,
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
let rainSheet = null;

let ring = null;
let rock = null;
let beam = null;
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
  rainSheet = rainSprite(k);

  ring = ringSprite(k);
  rock = rockSprite(k);
  beam = beamSprite(k);

  zoneTops = level.seed?[0,...[1,2].map(i=>level.platforms.find(p=>p.zone===i).y)]:[0,-2760,-5500];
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

let squash = 0;
let wasAir = false;
let climbEnd = false;
let stride = 0;

function drawHero(g, x, y, p, t, dt, anchor, armOnly = false, lip=null) {
  const cx = x + CFG.w / 2;
  const feet = y + CFG.h;
  const f = p.face;
  const air = p.ground < 0;
  if (wasAir && !air && !climbEnd) {
    squash = 1;
    emit(cx,feet,9,'#ffeea8',90,200,2,55);
  } else if (!wasAir && air && p.vy < -150) squash = -0.8;   // a jump stretches the body as it leaves the ground
  wasAir = air && !p.climb; climbEnd=false;
  squash *= Math.exp(-16*dt);
  const running = !air && Math.abs(p.vx) > 30;
  if (running) stride += dt * Math.abs(p.vx) * 0.058;

  // Scarf: a short chain that trails the neck.
  scarf[0] = cx - f * 4;
  scarf[1] = y + (CFG.h - 28);
  const follow = 1-Math.exp(-38*dt);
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
  g.scale(1 + squash * 0.125, 1 - squash * 0.125);
  g.translate(-cx, -feet);

  // Cloth always moves a little; it whips harder the faster the climber goes or the harder the wind blows.
  scarfTail(g,t,0.9 + 2.2*Math.min(1,Math.hypot(p.vx,p.vy)/420) + Math.min(1.6,Math.abs(windNow)*0.004));
  pilgrim(g,f,p,t,stride,air,running,lip||anchor,cx,feet);
  g.restore();
}

function scarfTail(g,t,amp) {
  // A wave runs down the cloth, bigger toward the tip, so it ripples instead of standing out like a blade.
  const ripple=i=>Math.sin(t*12-i*.62)*amp*(i/14)*(.7+.3*Math.sin(t*3.1+i));
  g.beginPath();
  for(const side of [-1,1]){
    const edge=i=>scarf[i+1]+ripple(i)+side*(4.2-i*.2);
    for(let j=0;j<8;j++){
      const i=side<0?j*2:14-j*2;
      const k=i-side*2, y=edge(i);
      if(!j||j===7)g.lineTo(scarf[i],y);
      else g.quadraticCurveTo(scarf[i],y,(scarf[i]+scarf[k])/2,(y+edge(k))/2);
    }
  }
  g.fillStyle='#cf1635';g.fill();g.lineWidth=1;g.strokeStyle='#290d20';g.stroke();
}

// Drifting pollen and petals, or a scrolling sheet of rain, in screen space.
const MOTES = 9;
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
  const w = view.w + 40;
  const h = view.h + 40;
  g.fillStyle = '#fffaf0';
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
let focusY = 0, leadX = 0;
let climbLatch=false;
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

function drawRetract(g, r, pose, hx, hy, face, t, dt,rig) {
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
    g.strokeStyle = ['#ffcb52','#7ef5ff','#ff8363'][rig]||'#f3d79a';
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
  g.strokeStyle = ['#ffcb52','#7ef5ff','#ff8363'][rig]||'#f3d79a';
  g.lineWidth = 1.9;
  // The braid dashes stream toward the hand, like the line is being hauled in.
  g.setLineDash(rig===1?[10,3]:rig===2?[2,2]:BRAID);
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
  hookTip(g, tx, ty, Math.atan2(ty - prevY, tx - prevX) + spin, fade, 1.3,rig);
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
      g.strokeStyle = ['#ffcb52','#7ef5ff','#ff8363'][rig]||'#f3d79a';
      g.lineWidth = 1.4;
      g.setLineDash(rig===1?[10,3]:rig===2?[2,2]:BRAID);
      g.beginPath();
      g.ellipse(hx - face * (9 + c * 2), hy + 11 + c * 1.6, 6.5 - c, 3.8, -0.25 * face, 0, TAU);
      g.stroke();
      g.setLineDash(SOLID);
    }
    g.globalAlpha = 1;
  }
}

// One stretch of rope: dark core with a pale braid on top, bending through (cx, cy).
function ropeStroke(g, hx, hy, tx, ty, cx, cy, alpha = 1, rig = -1) {
  g.globalAlpha = alpha;
  g.strokeStyle = '#3d2b1f';
  g.lineWidth = 3.6;
  g.beginPath();
  g.moveTo(tx, ty);
  g.quadraticCurveTo(cx, cy, hx, hy);
  g.stroke();
  g.strokeStyle = ['#ffcb52','#7ef5ff','#ff8363'][rig]||'#f3d79a';
  g.lineWidth = 1.8;
  g.setLineDash(rig===1?[10,3]:rig===2?[2,2]:BRAID);
  g.stroke();
  g.setLineDash(SOLID);
  g.globalAlpha = 1;
}

// The little steel hook at the end of the line, turned along the line.
function hookTip(g, x, y, ang, alpha = 1, scale = 1,rig=-1) {
  g.save();
  g.globalAlpha = alpha;
  g.translate(x, y);
  g.rotate(ang);
  g.scale(scale, scale);
  g.strokeStyle=['#ffd36b','#94f8ff','#ff9775'][rig]||'#cfd6e8';
  if(rig>=0){
    const head = new Path2D(['M-10 0H9L2 -5M9 0L2 5','M-8 0H7Q12 -9 2 -8M7 0Q12 9 2 8','M-10 0H10M8 -8V8M1 -6L8 0L1 6'][rig]);
    g.lineWidth=4.8;g.strokeStyle='#192e46';g.stroke(head);
    g.strokeStyle=['#ffcb52','#7ef5ff','#ff8363'][rig];g.lineWidth=2.3;g.stroke(head);
    g.restore();return;
  }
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
  g.save();
  g.lineJoin='round';g.lineCap='round';
  pilgrim(g,f,p,t,r.stride||0,air,running,anchor,cx,feet,color,true);
  g.restore();
  // A name over the head, and stars when they are stunned.
  g.font = '700 13px system-ui, sans-serif';
  g.textAlign = 'center';
  g.fillStyle = 'rgba(20,12,40,0.7)';
  g.fillText(r.persona.name, cx + 1, y - 9);
  g.fillStyle = color;
  g.strokeStyle='#18332c';g.lineWidth=3;g.strokeText(r.persona.name,cx,y-13);g.fillText(r.persona.name,cx,y-13);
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
  ghostStride+=Math.abs(gh.vx)*.001;
  g.save();g.globalAlpha=.36;
  pilgrim(g,ghostFace,gh,t,ghostStride,Math.abs(gh.vy)>80,Math.abs(gh.vx)>40,null,cx,feet,'#bfe9ff',true);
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
    if(r.out)continue;
    const y = r.p.y;
    if (y < top - 60 || y > bot + 60) continue;
    drawRival(g, r, alpha, t, dt);
  }
}

// Normalized fracture paths in the sandstone artwork, from rim to base.
const seams=[[-.03,-.03,-.03,-.03,-.03,-.03],
  [.21,.22,.24,.22,.25,.25],[.46,.50,.48,.46,.49,.46],
  [.80,.79,.77,.78,.75,.75],[1.03,1.03,1.03,1.03,1.03,1.03]];
function drawSand(g,q,s,x,y,t){
  g.save();
  g.translate(x,y);
  const w=q.w,h=w*.29;
  const paint=()=>g.drawImage(s.c,-ISLE_PAD_X,-ISLE_PAD_TOP,s.w,s.h);
  const fall=q.fall||0;
  if(!q.gone)paint();
  else for(let i=0;i<4;i++){
    const center=(seams[i][0]+seams[i+1][0])*w/2;
    g.save();
    g.translate(center+(i-1.5)*fall*78,fall*[95,-18,59,125][i]);
    g.rotate(fall*[-2.3,.9,-1.6,2.1][i]);g.translate(-center,0);
    g.beginPath();
    for(let j=0;j<6;j++)g.lineTo(seams[i][j]*w,h*(j*.24-.15));
    for(let j=5;j>=0;j--)g.lineTo(seams[i+1][j]*w,h*(j*.24-.15));
    g.closePath();g.clip();paint();g.restore();
  }
  // Sand streams strengthen under load and scatter once the ledge breaks.
  const alpha=g.globalAlpha,load=Math.min(1,q.timer/.65);
  for(let j=0;j<6+Math.floor(load*30);j++){
    const u=(t*1.8+j*.618+q.x*.02)%1;
    const site=[.14,.62,.92,.22,.48,.78][j%6];
    const dx=Math.sin(j*37)*(2+u*load*9+fall*85);
    const size=1+(j%4)*.46*load;
    g.globalAlpha=alpha*(1-u)*(.65+.35*load);
    g.fillStyle=['#ffe198','#bb662a','#f8b33d'][j%3];
    g.fillRect(w*site+dx,h*.24+u*u*(35+load*52),size,size*1.6);
  }
  g.restore();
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

  const zi = Math.round(zf);
  g.setTransform(k,0,0,k,0,0);
  valley(g,view.w,view.h,t,camX,camY,zf);
  skyLight(g,view.w,view.h,level.seed);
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
    if(a<.04)continue;
    g.save();
    g.beginPath();g.rect(w.x,w.y,w.w,w.h);g.clip();
    g.globalAlpha=Math.min(.95,.25+a*.65);
    for(let i=0;i<6;i++){
      const u=(i*.317+t*(.19+.32*a))%1;
      g.save();g.translate(w.x+(dir>0?u:1-u)*w.w,w.y+w.h*(i+.5)/6+Math.sin(t*3+i)*7);
      g.scale(dir,1);
      const len=50+85*a;
      g.beginPath();g.moveTo(-len,6);g.bezierCurveTo(-len*.65,-10,-len*.3,11,0,0);
      if(i%2===0){g.moveTo(-10,-3);g.lineTo(0,0);g.lineTo(-8,7)}
      g.lineWidth=3;g.strokeStyle='#27608770';g.stroke();
      g.lineWidth=1.6;g.strokeStyle='#fffef0';g.stroke();g.restore();
    }
    g.restore();
  }

  for (const s of level.signs) {
    if (!showSigns) break;
    if (s.y < top || s.y > bot) continue;
    const dist = s.y - py;
    if(dist < -165 || dist > 80) continue;
    g.save();
    g.globalAlpha=Math.min(1,(dist+165)/45,(80-dist)/50);
    g.font = 'bold 17px Georgia';
    g.textAlign = 'center';
    let str = touchSigns && s.touch ? s.touch : s.text;
    if (tapSigns) str = tapWords(str);
    if (s.twFor !== str) { s.tw = g.measureText(str).width; s.twFor = str; }
    const tw = s.tw;
    const fade=g.createLinearGradient(s.x-tw/2-40,0,s.x+tw/2+40,0);
    for(const [stop,c] of [[0,'#fff8db00'],[.14,'#fff8dbf0'],[.86,'#fff8dbf0'],[1,'#fff8db00']])fade.addColorStop(stop,c);
    g.fillStyle=fade;
    g.fillRect(s.x-tw/2-40,s.y-21,tw+80,31);
    g.fillStyle='#224634';
    g.fillText(str,s.x,s.y);g.restore();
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
    if(q.kind==='crumble')drawSand(g,q,s,q.x+ox,q.y+oy,t);
    else g.drawImage(s.c, q.x - ISLE_PAD_X + ox, q.y - ISLE_PAD_TOP + oy, s.w, s.h);
    g.globalAlpha = 1;
    if(q.summit) crate(g,q.x+q.w/2,q.y);
    else if (camps[i]) {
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

  freight(g,world,t,top,bot);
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
    g.save();
    g.translate(x,y);g.rotate(t*.8);
    g.fillStyle='#fff4b4';
    for(let j=0;j<4;j++){
      g.rotate(Math.PI/2);
      g.fillRect(19+Math.sin(t*3),-1,4,2);
    }
    g.restore();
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
    ropeStroke(g, hx, hy, tipX, tipY, mx, my,1,world.rig);
    hookTip(g, tipX, tipY, Math.atan2(tipY - my, tipX - mx),1,1,world.rig);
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
    drawRetract(g, retract, pose, hx, hy, p.face, t, dt,world.rig);
  }

  for (const q of particles) {
    if (q.life <= 0) continue;
    q.life -= dt;
    q.vy += q.g * dt;
    q.x += q.vx * dt;
    q.y += q.vy * dt;
    g.globalAlpha = Math.max(0, Math.min(1, (q.life / q.max) * 1.6));
    g.fillStyle = q.color;
    g.beginPath();g.ellipse(q.x,q.y,q.size*.32,q.size*.85,t*4+q.x,0,TAU);g.fill();
  }
  g.globalAlpha = 1;

  const storm = world.storm;
  if(storm.active && storm.y < camY+view.h+210)stormFront(g,camX,storm.y,view.w,camY+view.h,t,Math.max(0,Math.min(1,1-(storm.y-py)/600)));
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
  // Filter abrupt direction changes from the rope and moving platforms.
  const lead = 60*Math.tanh(p.vx/400);
  leadX = snap ? lead : leadX + (lead-leadX)*(1-Math.exp(-12*dt));
  let tx = px + CFG.w / 2 - view.w / 2 + leadX;
  // Ease the camera upward over the final approach so the crate clears the HUD.
  const distance=focusY-view.top;
  const u=endlessView?0:Math.max(0,Math.min(1,(700-distance)/270));
  const reveal=Math.max(0,Math.min(125,560-view.h*.6))*u*u*(3-2*u);
  const ty = focusY - view.h * 0.6 - reveal + Math.max(0, Math.min(150, (p.vy - 350) * 0.3));
  if (view.w >= WORLD_W + 120) tx = (WORLD_W - view.w) / 2;
  else tx = Math.max(-60, Math.min(WORLD_W + 60 - view.w, tx));
  if (snap) { view.camX = tx; view.camY = ty; return; }
  view.camX += (tx - view.camX) * (1 - Math.exp(-6 * dt));
  // Falling needs a quicker camera than climbing.
  view.camY += (ty - view.camY) * (1 - Math.exp(-(ty > view.camY ? 11 : 6.5) * dt));
}
