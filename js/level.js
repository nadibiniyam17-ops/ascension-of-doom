// The hand-built climb. Each call adds the next step of the route, so the
// route test (tools/route-test.mjs) can check every step can be made.
// J = jump to an isle. G = grapple (one or more rings) to an isle.
// x values are centres; "up" is measured from the previous isle's top.

// Small seeded wobble so the climb is never a tidy zigzag. The route test
// proves every step still works, so a seed is only kept if it passes.
export const LEVEL_SEED = 1;
export const RING_CLEAR = 80;

export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// How far a point is from the isle and the rock that hangs under it, allowing
// for anything that moves. Used to keep rope rings a clear length away.
export function ringClearance(a, platforms) {
  const am = a.move ? { x: a.move.ax || 0, y: a.move.ay || 0 } : { x: 0, y: 0 };
  let best = Infinity;
  for (const q of platforms) {
    const m = q.move ? (q.move.orbit ? { x: q.move.orbit, y: q.move.orbit } : { x: q.move.ax || 0, y: q.move.ay || 0 }) : { x: 0, y: 0 };
    const left = (q.ox ?? q.x) - m.x;
    const right = (q.ox ?? q.x) + q.w + m.x;
    const top = (q.oy ?? q.y) - 6 - m.y;
    const bot = (q.oy ?? q.y) + 16 + 40 + m.y;
    const dx = Math.max(0, left - (a.x + am.x), a.x - am.x - right);
    const dy = Math.max(0, top - (a.y + am.y), a.y - am.y - bot);
    best = Math.min(best, Math.hypot(dx, dy));
  }
  return best;
}

export function buildLevel(seed = LEVEL_SEED) {
  const wob = seeded(seed);
  const wiggle = (n) => (wob() * 2 - 1) * n;
  const platforms = [];
  const anchors = [];
  const hazards = [];
  const winds = [];
  const droppers = [];
  const signs = [];
  const route = [];
  let prev;

  const isle = (cx, y, w, extra = {}) => {
    const p = { x: cx - w / 2, y, w, h: 16, kind: 'isle', zone: zone, ...extra };
    platforms.push(p);
    return platforms.length - 1;
  };
  let zone = 0;

  const J = (cx, up, w, extra) => {
    w = Math.round(w * (0.92 + wob() * 0.16));
    cx = Math.max(w / 2 + 30, Math.min(1600 - w / 2 - 30, Math.round(cx + wiggle(34))));
    const to = isle(cx, platforms[prev].y - up + Math.round(wiggle(7)), w, extra);
    route.push({ from: prev, to, rings: [] });
    prev = to;
    return platforms[to];
  };
  // rings: [[x, up, extra], ...]
  const G = (rings, cx, up, w, extra) => {
    const base = platforms[prev].y;
    const ids = rings.map(([ax, aup, a = {}]) => {
      anchors.push({ x: Math.round(ax + wiggle(22)), y: base - aup + Math.round(wiggle(8)), kind: 'ring', ...a });
      return anchors.length - 1;
    });
    w = Math.round(w * (0.92 + wob() * 0.16));
    cx = Math.max(w / 2 + 30, Math.min(1600 - w / 2 - 30, Math.round(cx + wiggle(34))));
    const to = isle(cx, base - up + Math.round(wiggle(7)), w, extra);
    route.push({ from: prev, to, rings: ids });
    prev = to;
    return platforms[to];
  };
  const thorns = (q, offset, w) => hazards.push({ x: q.x + offset, y: q.y - 14, w, h: 14 });
  // Each tip has a wording for the on-screen buttons too.
  const sign = (q, text, touch = text) => signs.push({ x: q.x + q.w / 2, y: q.y - 92, text, touch });

  // ---------- Zone 1: Morning Reef ----------
  prev = isle(800, 0, 520, { camp: 0, kind: 'camp' });
  sign(platforms[prev], 'A / D to run    SPACE to jump', '◀ ▶ to run    JUMP to jump');
  const q0 = J(1060, 80, 170);
  sign(q0, 'Fall short? Hold toward the isle to climb up');
  J(1270, 90, 150);
  let q = J(1040, 90, 170);
  sign(q, 'Aim at a ring, HOLD the mouse (or E)', 'Touch a ring and HOLD (or hold LINE)');
  q = G([[880, 270]], 690, 250, 220);
  sign(q, 'Hold W to reel up, SPACE to leap off', 'Hold ▲ to reel up, JUMP to leap off');
  G([[520, 260]], 370, 240, 200);
  J(170, 85, 150);
  J(360, 95, 140);
  J(560, 90, 130, { kind: 'crumble' });
  q = J(760, 85, 190);
  sign(q, 'Swing with A / D, let go on the way up', 'Swing with ◀ ▶, let go on the way up');
  G([[930, 220], [1150, 320]], 1340, 290, 200);
  J(1380, 92, 130, { kind: 'crumble' });
  G([[1200, 245]], 1020, 225, 150, { kind: 'crumble' });
  q = G([[870, 240]], 760, 230, 170);
  winds.push({ x: 260, y: q.y - 380, w: 760, h: 400, force: 330, period: 6.3, phase: 0.55 });
  q = G([[610, 235]], 300, 220, 420, { camp: 1, kind: 'camp' });
  sign(q, 'Camp reached. The storm is stirring!');

  // ---------- Zone 2: Sunset Gardens ----------
  zone = 1;
  J(250, 80, 130, { move: { ax: 55, ay: 0, period: 4.5, phase: 0 } });
  J(490, 85, 140);
  J(700, 80, 150);
  J(900, 85, 150, { kind: 'moss' });
  q = J(1090, 90, 220);
  thorns(q, 122, 44);
  J(1330, 88, 150);
  J(1230, 90, 130, { kind: 'moss' });
  G([[1060, 250, { move: { ax: 70, ay: 0, period: 5, phase: 0.2 } }]], 880, 240, 200);
  q = J(660, 80, 160);
  winds.push({ x: 180, y: q.y - 420, w: 720, h: 440, force: -520, period: 5, phase: 0 });
  G([[520, 260]], 390, 240, 180);
  J(190, 90, 140);
  J(380, 70, 110, { move: { orbit: 46, period: 5.5, phase: 0 } });
  J(610, 90, 180, { kind: 'moss' });
  G([[760, 230], [990, 340]], 1180, 310, 220);
  q = J(1410, 90, 180);
  thorns(q, 110, 50);
  J(1220, 95, 120, { kind: 'crumble' });
  G([[1070, 240]], 900, 220, 130, { move: { ax: 0, ay: 50, period: 4, phase: 0 } });
  q = J(690, 75, 190);
  winds.push({ x: 320, y: q.y - 420, w: 760, h: 440, force: 480, period: 4.4, phase: 0.3 });
  G([[560, 250]], 400, 225, 160);
  G([[560, 230]], 760, 220, 170);
  q = G([[930, 240]], 1120, 220, 420, { camp: 2, kind: 'camp' });
  sign(q, 'Last camp. Watch for falling rock!');

  // ---------- Zone 3: Storm Crown ----------
  zone = 2;
  J(1410, 85, 170);
  q = J(1220, 90, 140);
  droppers.push({ x: 1220, y: q.y - 560, period: 2.6, phase: 0 });
  J(1000, 95, 130, { kind: 'crumble' });
  q = J(790, 85, 200);
  droppers.push({ x: 850, y: q.y - 560, period: 3.1, phase: 1.2 });
  G([[640, 260]], 480, 240, 190);
  J(250, 90, 150);
  G([[380, 250, { kind: 'break' }], [600, 350, { kind: 'break' }]], 790, 320, 190);
  q = J(1020, 85, 130, { move: { ax: 80, ay: 0, period: 3.8, phase: 0.5 } });
  winds.push({ x: 700, y: q.y - 400, w: 760, h: 420, force: -560, period: 3.8, phase: 0 });
  q = J(1240, 90, 180);
  thorns(q, 100, 44);
  G([[1390, 250]], 1430, 230, 130, { kind: 'crumble' });
  G([[1270, 230, { move: { ax: 0, ay: 60, period: 3.6, phase: 0 } }]], 1090, 210, 180);
  q = J(870, 90, 130, { kind: 'moss' });
  droppers.push({ x: 870, y: q.y - 560, period: 2.3, phase: 0.6 });
  J(650, 85, 140, { kind: 'crumble' });
  G([[500, 240, { kind: 'break' }]], 350, 220, 180);
  J(180, 90, 130, { move: { orbit: 40, period: 4, phase: 0.25 } });
  J(400, 90, 170);
  q = G([[560, 250], [780, 350, { kind: 'break' }]], 980, 330, 170);
  winds.push({ x: 500, y: q.y - 400, w: 800, h: 420, force: 640, period: 3.3, phase: 0.8 });
  G([[880, 230]], 700, 220, 160, { kind: 'crumble' });
  q = G([[760, 240], [900, 420]], 800, 450, 460, { summit: true, kind: 'camp' });
  sign(q, 'THE SKYHEART');

  spreadRings(platforms, anchors, route);

  return {
    platforms, anchors, hazards, winds, droppers, signs, route,
    top: platforms[prev].y,
  };
}

// Nudge any ring that sits too close to an isle to the nearest spot that is
// RING_CLEAR away from all of them, while keeping the first ring of a step
// within comfortable reach of the isle it is grabbed from.
export function spreadRings(platforms, anchors, route) {
  const start = new Map();
  for (const r of route) if (r.rings.length) start.set(r.rings[0], r.from);
  anchors.forEach((a, i) => {
    if (ringClearance(a, platforms) >= RING_CLEAR) return;
    const from = start.has(i) ? platforms[start.get(i)] : null;
    const ok = (x, y) => {
      if (x < 40 || x > 1560 || y > a.y + 12) return false;
      const t = { ...a, x, y };
      if (ringClearance(t, platforms) < RING_CLEAR) return false;
      if (from) {
        const sx = Math.max(from.x + 10, Math.min(from.x + from.w - 10, x));
        const reach = Math.hypot(x - sx, y - (from.y - 17));
        if (reach > 270 || from.y - 17 - y < 140) return false;
      }
      return true;
    };
    for (let r = 4; r <= 150; r += 4) {
      let best = null;
      for (let k = 0; k < 36; k++) {
        const ang = (k / 36) * Math.PI * 2;
        const x = Math.round(a.x + Math.cos(ang) * r);
        const y = Math.round(a.y + Math.sin(ang) * r);
        if (!ok(x, y)) continue;
        // Prefer staying level or going up over dropping toward the isles.
        const score = r - (y < a.y ? 6 : 0);
        if (!best || score < best.score) best = { x, y, score };
      }
      if (best) { a.x = best.x; a.y = best.y; a.ox = best.x; a.oy = best.y; break; }
    }
  });
}
