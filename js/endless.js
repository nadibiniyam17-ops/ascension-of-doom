// Endless climb: an unending run of isles built a step at a time as you rise.
// Every step is cut from the same shapes as the hand-built route, so it can be
// made with the same moves. tools/endless-test.mjs plays thousands of them.
import { seeded, ringClearance, RING_CLEAR } from './level.js';
import { passableCo } from './botcheck.js';
import { WORLD_W } from './sim.js';

export const BAND = 2800; // height of one scenery zone

// 0, 1, 2, 1, 0, 1, 2 ... so neighbouring zones always blend into each other.
export const zoneOfBand = (k) => [0, 1, 2, 1][((k % 4) + 4) % 4];
export const zoneAtY = (y) => zoneOfBand(Math.floor(Math.max(0, -y) / BAND));

const EDGE = 40;

export function createEndless(seed = 1) {
  const rnd = seeded(seed);
  const between = (a, b) => a + rnd() * (b - a);
  const level = { platforms: [], anchors: [], hazards: [], winds: [], droppers: [], signs: [], route: [], top: 0, endless: true };
  const { platforms, anchors } = level;
  let steps = 0;
  let lastWind = -99;
  let dir = 1;
  let nextDir = rnd() < 0.5 ? 1 : -1;

  platforms.push({ x: 540, y: 0, w: 520, h: 16, kind: 'camp', camp: 0, zone: 0 });
  let prev = 0;

  const centre = (q) => q.x + q.w / 2;
  const clampX = (cx, w) => Math.max(w / 2 + EDGE, Math.min(1600 - w / 2 - EDGE, Math.round(cx)));
  const zoneFor = (y) => zoneAtY(y);

  function roomFor(newPlatforms, newRings) {
    const nearP = platforms.slice(-14);
    const nearR = anchors.slice(-12);
    const all = nearP.concat(newPlatforms);
    for (const r of newRings) {
      if (r.x < 60 || r.x > 1540) return false;
      if (ringClearance(r, all) < RING_CLEAR) return false;
    }
    for (const r of nearR) if (ringClearance(r, newPlatforms) < RING_CLEAR) return false;
    // Isles must not crowd each other either.
    for (const q of newPlatforms) {
      for (const o of nearP.concat(newPlatforms)) {
        if (o === q) continue;
        const overlapX = q.x < o.x + o.w + 24 && q.x + q.w + 24 > o.x;
        if (overlapX && Math.abs(q.y - o.y) < 62 && !(o === platforms[prev] && q.y < o.y - 70)) return false;
      }
    }
    return true;
  }

  function isle(cx, y, w, extra = {}) {
    return { x: Math.round(cx - w / 2), y: Math.round(y), w, h: 16, kind: 'isle', zone: zoneFor(y), ...extra };
  }

  function pickKind(d, w, forceDirect) {
    const extra = {};
    const r = rnd();
    if (w >= 120 && w <= 160 && r < 0.1 + 0.18 * d) extra.kind = 'crumble';
    else if (r < 0.28 + 0.18 * d) extra.kind = 'moss';
    return forceDirect ? {} : extra;
  }

  function tryJump(d, s) {
    const a = platforms[prev];
    const w = Math.round(between(112, 180));
    const moving = rnd() < 0.08 + 0.2 * d;
    const up = between(74, 92);
    const gap = moving ? between(18, 48) : between(22, 70 + 40 * d);
    const cx = s > 0 ? a.x + a.w + gap + w / 2 : a.x - gap - w / 2;
    if (cx - w / 2 < EDGE || cx + w / 2 > 1600 - EDGE) return null;
    const extra = moving
      ? { move: { ax: Math.round(between(34, 50)), ay: 0, period: +between(3.6, 5).toFixed(2), phase: +rnd().toFixed(2) } }
      : pickKind(d, w, false);
    const q = isle(cx, a.y - up, w, extra);
    return { platforms: [q], rings: [], target: q };
  }

  function tryGrapple(d, s, double) { // double: false = one ring, or the number of rings in a chain
    const a = platforms[prev];
    const ac = centre(a);
    const rings = [];
    let target;
    if (!double) {
      const rdx = between(130, 172);
      const rup = between(226, 262);
      const w = Math.round(between(130, 210));
      const tdx = rdx * between(1.9, 2.15);
      const tup = rup - between(14, 34);
      const ring = { x: Math.round(ac + s * rdx), y: Math.round(a.y - rup), kind: 'ring' };
      if (d > 0.22 && rnd() < 0.1 + 0.18 * d) ring.kind = 'break';
      else if (d > 0.3 && rnd() < 0.12) ring.move = { ax: 0, ay: Math.round(between(40, 56)), period: +between(3.6, 4.6).toFixed(2), phase: +rnd().toFixed(2) };
      rings.push(ring);
      const cx = clampX(ac + s * tdx, w);
      target = isle(cx, a.y - tup, w, w <= 160 && rnd() < 0.12 * d ? { kind: 'crumble' } : {});
    } else {
      // A chain of rings with one isle at the end: the higher you climb, the longer the chain.
      const n = double === true ? 2 : double;
      const w = Math.round(between(170, 224));
      // Each ring sits one steady reach beyond the last, so every swing is about the same size.
      let lastDx = between(130, 172);
      let lastUp = 222 + between(-8, 8);
      for (let k = 0; k < n; k++) {
        if (k > 0) { lastDx += between(205, 232); lastUp += between(94, 108); }
        const r = { x: Math.round(ac + s * lastDx), y: Math.round(a.y - lastUp), kind: 'ring' };
        if (k === n - 1 && d > 0.3 && rnd() < 0.3) r.kind = 'break';
        rings.push(r);
      }
      const last = { dx: lastDx, up: lastUp };
      const cx = clampX(ac + s * (last.dx + between(185, 200)), w);
      target = isle(cx, a.y - (last.up - between(22, 30)), w);
    }
    return { platforms: [target], rings, target };
  }

  function dressUp(step, d) {
    const q = step.target;
    // Thorns only where the next step turns back, so they sit off the way through.
    if (q.w >= 196 && d > 0.15 && rnd() < 0.3 * d + 0.05) {
      nextDir = -dir;
      const offset = dir > 0 ? q.w - 78 : 34;
      level.hazards.push({ x: q.x + offset, y: q.y - 14, w: 44, h: 14 });
    }
    // Gusty stretches from the gardens up, never twice in a short run.
    if (zoneFor(q.y) >= 1 && d > 0.2 && steps - lastWind > 14 && rnd() < 0.12) {
      lastWind = steps;
      level.winds.push({ x: Math.round(Math.max(0, Math.min(WORLD_W - 760, centre(q) - 380))), y: q.y - 400, w: 760, h: 420, force: (rnd() < 0.5 ? -1 : 1) * Math.round(between(380, 600)), period: +between(3.3, 6.2).toFixed(2), phase: +rnd().toFixed(2) });
    }
    if (d > 0.4 && rnd() < 0.16 * d) {
      level.droppers.push({ x: Math.round(centre(q) + between(-70, 70)), y: q.y - 560, period: +between(2.5, 3.6).toFixed(2), phase: +rnd().toFixed(2) });
    }
  }

  // One step of the climb, built as a generator: checking a long chain with the physics can take a
  // few milliseconds, so while playing it is done in small slices between frames.
  function* stepCo() {
    const d = Math.min(1, steps / 110);
    const a = platforms[prev];
    dir = nextDir;
    const ac = centre(a);
    if (ac < 380) dir = 1;
    else if (ac > 1220) dir = -1;
    nextDir = rnd() < 0.62 ? dir : -dir;
    let chosen = null;
    for (let tries = 0; tries < 16 && !chosen; tries++) {
      const r = rnd();
      const early = steps < 4;
      const s = tries > 8 ? -dir : dir;
      let step;
      // Isles thin out as you rise: small hops fade away and ring chains get longer.
      const sc = Math.min(1, steps / 80);
      const wJump = 0.02 + 0.3 * (1 - sc) ** 1.5;
      const wOne = 0.08 + 0.2 * (1 - sc);
      const wTwo = steps < 10 ? 0 : 0.06 + 0.24 * (1 - sc);
      const wThree = steps < 18 ? 0 : 0.22;
      const wFour = steps < 34 ? 0 : 0.3 * sc;
      const wFive = steps < 60 ? 0 : 0.3 * sc;
      let pick = r * (wJump + wOne + wTwo + wThree + wFour + wFive);
      if (tries >= 12 || early || (pick -= wJump) < 0) step = tryJump(d, s);
      else if ((pick -= wOne) < 0) step = tryGrapple(d, s, false);
      else if ((pick -= wTwo) < 0) step = tryGrapple(d, s, 2);
      else if ((pick -= wThree) < 0) step = tryGrapple(d, s, 3);
      else if ((pick -= wFour) < 0) step = tryGrapple(d, s, 4);
      else step = tryGrapple(d, s, 5);
      // A chain that nothing can make is never handed out.
      if (step && roomFor(step.platforms, step.rings) && (step.rings.length < 2 || (yield* passableCo(a, step.target, step.rings, { platforms: platforms.slice(-14), anchors: anchors.slice(-12), hazards: level.hazards.slice(-8), droppers: level.droppers.slice(-8) })))) chosen = step;
    }
    if (!chosen) chosen = tryJump(d, ac < 800 ? 1 : -1);
    const ringIds = chosen.rings.map((r) => { anchors.push(r); return anchors.length - 1; });
    platforms.push(chosen.target);
    level.route.push({ from: prev, to: platforms.length - 1, rings: ringIds });
    prev = platforms.length - 1;
    steps++;
    dressUp(chosen, d);
    level.top = chosen.target.y;
  }

  const runAll = (co) => { for (;;) if (co.next().done) return; };
  const step = () => runAll(stepCo());

  // Build the first stretch so there is already a climb on screen.
  for (let i = 0; i < 16; i++) step();

  // Keep building until there is a good run of isles above y.
  function extendTo(y, limit = 6) {
    for (let n = 0; n < limit && platforms[prev].y > y - 1700; n++) step();
  }

  // While playing: work on the next step for a moment each sim step, and hand it over when it is done.
  let building = null;
  function extendSome(w, budgetMs) {
    const t0 = performance.now();
    while (performance.now() - t0 < budgetMs) {
      if (!building) {
        if (platforms[prev].y <= w.player.y - 2400) return;
        building = stepCo();
      }
      if (building.next().done) { building = null; sync(w); }
    }
  }

  // Copy anything new into a running world.
  function sync(world) {
    while (world.platforms.length < platforms.length) {
      const p = platforms[world.platforms.length];
      world.platforms.push({ ...p, ox: p.x, oy: p.y, dx: 0, dy: 0, timer: 0, gone: false, fall: 0 });
    }
    while (world.anchors.length < anchors.length) {
      const a = anchors[world.anchors.length];
      world.anchors.push({ ...a, ox: a.x, oy: a.y, broken: false, timer: 0, fall: 0 });
    }
    while (world.droppers.length < level.droppers.length) {
      const dr = level.droppers[world.droppers.length];
      world.droppers.push({ ...dr, t: dr.phase });
    }
  }

  return {
    level,
    step,
    sync,
    attach(world) {
      world.endless = true;
      world.peak = 0;
      world.storm.active = true;
      world.storm.grace = 8;
      world.extend = (w) => {
        extendSome(w, 1.0);
      };
    },
  };
}
