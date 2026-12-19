// A rival climber. It plays the same simulation as the player, in a world of its own, so it swings,
// falls, gets caught by its own storm and wears its own gear. It has no script: at every isle it
// tries a handful of ways to make the next step on a copy of its world (a step costs about a
// millisecond to try), then does the best one it found. Skill decides how many ways it compares,
// how long it dithers and how often it picks a bad one on purpose.
import { createWorld, step, shock, STEP, CFG } from './sim.js';

const NONE = { left: false, right: false, up: false, down: false, jumpHeld: false, jumpPressed: false, hookHeld: false, hookPressed: false, abilityPressed: false, aimActive: true, aimX: 0, aimY: 0 };

// Ways of making a step: where to stand to start, how far up the rope to climb before letting go,
// where to aim the landing, how long to hold on. The same family the route test uses.
export const STYLES = [];
for (const offset of [0, -40, 40, -90, 90]) {
  for (const len of [3, 40, 110]) {
    for (const land of [0, -40, 40, -75]) {
      STYLES.push({ offset, len, land, hold: 2.5 });
      for (const hold of [2, 3.5, 5]) STYLES.push({ offset, len, land, hold, timed: true });
    }
  }
}
const WAITS = [0, 0.6, 1.3, 2.1, 3, 4];

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function cloneWorld(w) {
  return {
    ...w,
    events: [],
    platforms: w.platforms.map((p) => ({ ...p })),
    anchors: w.anchors.map((a) => ({ ...a })),
    droppers: w.droppers.map((d) => ({ ...d })),
    rocks: w.rocks.map((r) => ({ ...r })),
    storm: { ...w.storm },
    player: { ...w.player },
  };
}

// The nearest thorns ahead on this isle (in the direction of travel) and how far off they are.
function thornsAhead(w, A, p, dir) {
  let best = null;
  for (const z of w.hazards) {
    if (Math.abs(z.y + z.h - A.y) > 4 || z.x + z.w < A.x || z.x > A.x + A.w) continue;
    const gap = dir > 0 ? z.x - (p.x + CFG.w) : p.x - (z.x + z.w);
    if (gap > -CFG.w + 4 && (best === null || gap < best)) best = gap;
  }
  return best;
}

// Keeps a hop going: a short leap over thorns, let go early so it stays low.
function hopping(w, d, p, inp, dir, A) {
  if (p.ground >= 0) {
    d.hop = false;
    const gap = thornsAhead(w, A, p, dir);
    if (gap !== null && gap > -4 && gap < 10) { inp.jumpPressed = true; inp.jumpHeld = true; d.hop = true; }
  } else if (d.hop) inp.jumpHeld = p.vy < -d.style.hopV;
}

// Stands still on an isle against a push (wind, a slope of moss): brakes in time to stop on the spot.
function holdAt(p, A, x, inp) {
  if (p.ground < 0 || p.stun > 0) return;
  const dec = A.kind === 'moss' ? 900 : 3800;
  const stopAt = p.x + (p.vx * Math.abs(p.vx)) / (2 * dec);
  const dx = x - p.x;
  if (Math.abs(dx) > 3 || Math.abs(p.vx) > 12) {
    if (dx > 0) { if (stopAt > x + 2) inp.left = true; else inp.right = true; }
    else if (stopAt < x - 2) inp.right = true; else inp.left = true;
    if (Math.abs(dx) <= 3 && Math.abs(p.vx) < 40) inp.left = inp.right = false;
  }
}

export function newDrive(n, wait, style) {
  return { n, wait, style, phase: 0, t: 0, tGo: 0, ring: 0, held: 0, jumped: false, left: false, limit: 18 };
}

// One tick of the controller. Fills `inp`. Returns 0 while going, 1 when it landed on the target
// and -1 when the attempt is over without that.
export function drive(w, route, d, inp) {
  const { from, to, rings } = route[d.n];
  const p = w.player;
  const A = w.platforms[from];
  const B = w.platforms[to];
  const style = d.style;
  d.t += STEP;
  if (p.ground === to) {
    // Landed. Brake until it stands still, so a slippery isle does not carry it over the edge.
    if (Math.abs(p.vx) < 105) return 1;
    if (p.vx > 0) inp.left = true; else inp.right = true;
    return 0;
  }
  if (w.events.includes('caught') || w.finished || p.y > A.y + 420) return -2;
  if (d.t > d.limit) return -1;
  const cx = p.x + CFG.w / 2;
  const tx = B.x + B.w / 2 + style.land;
  const steer = () => { if (cx < tx - 8) inp.right = true; else if (cx > tx + 8) inp.left = true; };

  // A clear run-up can carry momentum into the jump. The planner tests
  // this against the same hazards and winds before committing to it.
  if (d.phase === 0 && style.running && !rings.length) {
    d.phase = 2;
    d.tGo = d.t;
  }
  if (d.phase === 0) {
    // Walk to where the step starts, and stand still there. Thorns on the isle are walked around, not over.
    const first = rings.length ? w.anchors[rings[0]] : null;
    const aimX = first ? first.x : B.x + B.w / 2;
    let lo = A.x + 4;
    let hi = A.x + A.w - CFG.w - 4;
    if (!style.hopV) {
      for (const z of w.hazards) {
        if (Math.abs(z.y + z.h - A.y) > 4 || z.x + z.w < A.x || z.x > A.x + A.w) continue;
        if (z.x + z.w <= p.x + 2) lo = Math.max(lo, z.x + z.w + 4);
        else if (z.x >= p.x + CFG.w - 2) hi = Math.min(hi, z.x - CFG.w - 4);
      }
    }
    const startX = clamp(aimX - CFG.w / 2 + style.offset, lo, Math.max(lo, hi));
    if (p.ground >= 0 && p.ground !== from) return -1;
    const dx = startX - p.x;
    const dec = A.kind === 'moss' ? 900 : 3800;
    const stopAt = p.x + (p.vx * Math.abs(p.vx)) / (2 * dec);
    if (Math.abs(dx) > 4 || Math.abs(p.vx) >= 25) {
      // Run toward the spot, and brake in time to stop on it.
      if (dx > 0) { if (stopAt > startX + 2) inp.left = true; else inp.right = true; }
      else if (stopAt < startX - 2) inp.right = true; else inp.left = true;
      if (style.hopV && (inp.right || inp.left)) hopping(w, d, p, inp, inp.right ? 1 : -1, A);
      if (Math.abs(dx) <= 4 && Math.abs(p.vx) < 60) { inp.left = inp.right = false; }
    } else if (p.ground === from) { d.phase = 1; d.tWait = d.t; d.holdOff = p.x - A.x; }
    return 0;
  }
  if (d.phase === 1) {
    if (d.t - d.tWait >= d.wait) { d.phase = 2; d.tGo = d.t; }
    else holdAt(p, A, A.x + d.holdOff, inp);
    return 0;
  }

  if (p.ground < 0) d.left = true;
  else if (d.left || (p.ground !== from && d.t - d.tGo > 0.3)) return p.ground === to ? 1 : -1;

  if (!rings.length) {
    if (p.ground === from && !d.jumped) {
      const dir = Math.sign(tx - cx) || 1;
      let edge = dir > 0 ? A.x + A.w - CFG.w - 6 : A.x + 6;
      // Thorns between here and the edge: leap from just before them instead.
      if (!style.hopV) {
        for (const z of w.hazards) {
          if (Math.abs(z.y + z.h - A.y) > 4 || z.x + z.w < A.x || z.x > A.x + A.w) continue;
          if (dir > 0 && z.x >= p.x + CFG.w - 2) edge = Math.min(edge, z.x - CFG.w - 4);
          if (dir < 0 && z.x + z.w <= p.x + 2) edge = Math.max(edge, z.x + z.w + 4);
        }
      }
      const gap = Math.max(0, dir > 0 ? B.x - (A.x + A.w) : A.x - (B.x + B.w));
      if (gap > 20 && (dir > 0 ? p.x < edge : p.x > edge)) { steer(); if (style.hopV) hopping(w, d, p, inp, dir, A); }
      else { inp.jumpPressed = true; d.jumped = true; steer(); }
      inp.jumpHeld = true;
    } else if (d.hop && !d.jumped) { steer(); hopping(w, d, p, inp, Math.sign(tx - cx) || 1, A); }
    else { inp.jumpHeld = true; steer(); }
  } else if (d.ring < rings.length) {
    const a = w.anchors[rings[d.ring]];
    inp.aimX = a.x;
    inp.aimY = a.y;
    inp.hookHeld = true;
    if (p.rope !== rings[d.ring]) {
      inp.hookPressed = true;
      if (p.rope >= 0) { inp.hookHeld = false; inp.hookPressed = false; }
      if (d.ring > 0 && p.rope < 0) steer();
    } else {
      d.held += STEP;
      inp.up = true;
      if (style.timed) { if (p.vx >= 0) inp.right = true; else inp.left = true; }
      const next = d.ring + 1 < rings.length ? w.anchors[rings[d.ring + 1]].x : tx;
      const toward = !style.timed || p.vx * Math.sign(next - cx) > 60;
      if ((p.len <= w.cfg.ropeMin + style.len && toward) || d.held > style.hold) {
        inp.jumpPressed = true;
        inp.jumpHeld = true;
        inp.hookHeld = false;
        d.ring++;
        d.held = 0;
      }
    }
  } else { inp.jumpHeld = true; steer(); }
  return 0;
}

function resetInput(inp) {
  inp.left = inp.right = inp.up = inp.down = inp.jumpHeld = inp.jumpPressed = inp.hookHeld = inp.hookPressed = false;
  inp.abilityPressed = false;
}

// Tries one way of making a step on a copy of the world. Returns { ok, t }.
export function evaluate(live, route, n, wait, style) {
  const w = cloneWorld(live);
  const d = newDrive(n, wait, style);
  const inp = { ...NONE };
  for (;;) {
    resetInput(inp);
    const r = drive(w, route, d, inp);
    if (r) return { ok: r === 1, t: d.t, fell: r === -2, x: w.player.x };
    step(w, inp);
  }
}

export class Racer {
  // persona: { name, color, skill (0 to 1), relic }. mods: the world's gear numbers.
  constructor(level, persona, mods, rng, rules = {}) {
    this.level = level;
    this.route = level.route;
    this.persona = persona;
    this.rng = rng;
    this.world = createWorld(level, false, mods);
    this.world.stormAlways = true;
    this.world.storm.active = true;
    this.world.storm.grace = rules.grace ?? 14;
    this.fromStep = new Map();
    level.route.forEach((r, i) => this.fromStep.set(r.from, i));
    this.mode = 'settle';      // settle | think | plan | go
    this.inp = { ...NONE };
    this.d = null;
    this.think = 0;
    this.finished = false;
    this.finishT = 0;
    this.falls = 0;
    this.cdBolt = 8 + rng() * 6;
    this.facing = 1;
    this.stepN = 0;
    this.attempts = 0;
    this.cursor = 0;
    this.holdX = null;
    this.stable = 0;           // ticks in a row on solid ground
    this.air = 0;              // ticks in a row in the air while waiting
    this.failsAt = new Map();  // how often each step has gone wrong
    this.avoid = new Map();    // landing spots that left no way on, by the step that led there
    // How the rival plays: how many sound routes it compares and how long it takes to decide.
    const sk = persona.skill;
    this.compare = sk >= 0.85 ? 3 : sk >= 0.6 ? 2 : 1;
    this.dither = (persona.think ?? 1.4 - 1.3 * sk) * .065;
    this.order = new Map();
    this.sinceStep = 0;        // ticks since the rival last moved on to a new step
    this.lastStepN = 0;
  }

  get p() { return this.world.player; }

  height() {
    const w = this.world;
    return Math.max(0, (w.platforms[w.camps[0]].y - (this.p.y + CFG.h)) / 10);
  }

  shock(seconds) {
    if (this.finished || !shock(this.world, seconds)) return false;
    this.mode = 'settle';
    this.d = null;
    return true;
  }

  // One tick of the world.
  tick() {
    const w = this.world;
    const p = w.player;
    const inp = this.inp;
    resetInput(inp);
    if (this.out || this.finished) return;

    // A watchdog. Very rarely a rival can end up repeating something that goes nowhere. If it has
    // not moved on to a new step in a long while, count the step as failed twice and start it fresh,
    // so the next try is picked differently instead of the rival standing there for the rest of the race.
    if (this.stepN !== this.lastStepN) { this.lastStepN = this.stepN; this.sinceStep = 0; }
    else if (++this.sinceStep > 120 * 25) {
      this.sinceStep = 0;
      this.failsAt.set(this.stepN, (this.failsAt.get(this.stepN) || 0) + 2);
      this.order.delete(this.stepN);
      this.mode = 'settle';
      this.d = null;
      this.stable = 0;
    }

    if (this.mode === 'go') {
      const r = drive(w, this.route, this.d, inp);
      if (r < 0) this.failsAt.set(this.stepN, 1 + (this.failsAt.get(this.stepN)||0));
      if (r) { this.mode = 'settle'; resetInput(inp); }
    }
    this.stable = p.ground >= 0 && p.rope < 0 ? this.stable + 1 : 0;
    // Standing around when the ground goes: it is no longer a planned stop.
    if ((this.mode === 'think' || this.mode === 'plan') && p.ground < 0) { if (++this.air > 10) { this.mode = 'settle'; this.air = 0; } } else this.air = 0;
    // A crumbling isle gives no time to be sure of the footing.
    const need = p.ground >= 0 && w.platforms[p.ground].kind === 'crumble' ? 1 : 2;
    if (this.mode === 'settle' && this.stable >= need && p.stun <= 0 && Math.abs(p.vx) < 25) {
      const n = this.fromStep.get(p.ground);
      if (n !== undefined) {
        this.stepN = n;
        // No dithering on an isle that is falling apart under foot.
        const g = w.platforms[p.ground];
        // ...nor under a rock that is about to fall.
        const cx = p.x + CFG.w / 2;
        const rocky = w.droppers.some((d) => Math.abs(d.x - cx) < 90 && d.y < p.y && p.y - d.y < 720);
        this.think = g.kind === 'crumble' || rocky || (w.storm.active && w.storm.y - p.y < 210) ? 0 : this.dither * (0.5 + this.rng()) / (1 + (this.failsAt.get(n)||0));
        this.cursor = 0;
        this.mode = 'think';
      }
    }
    if (this.mode === 'think') {
      this.think -= STEP;
      if (this.think <= 0) this.mode = 'plan';
    }
    // Waiting on an isle: stand still against the wind.
    if (this.mode === 'think' || this.mode === 'plan') {
      const G = p.ground >= 0 ? w.platforms[p.ground] : null;
      // Held relative to the isle, so a moving one carries the rival along.
      if (this.holdX === null && G) this.holdX = p.x - G.x;
      if (G) holdAt(p, G, G.x + this.holdX, inp);
    } else this.holdX = null;
    if (p.vx > 5) this.facing = 1; else if (p.vx < -5) this.facing = -1;
    step(w, inp);
    for (let i = 0; i < w.events.length; i++) {
      const ev = w.events[i];
      if (ev === 'summit') { this.finished = true; this.finishT = w.time; }
      else if(ev==='eliminated'){this.out=true;this.mode='out';this.d=null;}
      else if (ev === 'caught') { this.falls++; this.failsAt.set(this.stepN, (this.failsAt.get(this.stepN) || 0) + 1); this.mode = 'settle'; this.stable = 0; }
    }
  }

  // Works out the next step from where the rival stands right now. Called between ticks, so what
  // it tries is exactly what the next tick will do. It stops at `deadline` (ms) and picks up next time.
  work(deadline) {
    if (this.mode !== 'plan') return;
    const n = this.stepN;
    const list = this.candidates(n);
    let best = null;
    let found = 0;
    let tried = 0;
    // A step that has already gone wrong is tried again with a different pick, so it cannot repeat for ever.
    const fails = this.failsAt.get(n) || 0;
    const want = this.compare + Math.min(4, fails * 2);
    // Past the first three waits there is little left worth trying: give up rather than stand there for seconds.
    const stop = Math.min(list.length, 3 * 240 + (list.length > 1440 ? 120 : 0));
    while (this.cursor < stop) {
      const [wait, style] = list[this.cursor++];
      const r = evaluate(this.world, this.route, n, wait, style);
      tried++;
      const unsafe = this.avoid.get(n)?.some(ax=>Math.abs(ax-r.x)<30);
      if (r.ok && unsafe && tried < 8 && performance.now() < deadline) continue;
      if (r.ok) {
        // d.t includes the wait already. Prefer room to brake near an edge.
        const b = this.world.platforms[this.route[n].to];
        const margin = Math.min(r.x - b.x, b.x+b.w-r.x-CFG.w);
        const t = r.t + (b.move ? 0 : Math.max(0,16-margin)*.016);
        if (!best || t < best.t) best = {wait,style,t};
        if (++found >= want) break;
      }
      if (tried >= 1 && performance.now() > deadline) break;
    }
    if (best) this.begin(best);
    else if (this.cursor >= stop) {
      // Nothing works from here: remember where the last step put us, and land somewhere else next time.
      if (n > 0 && this.p.ground >= 0) this.avoid.set(n - 1, [...(this.avoid.get(n - 1) || []).slice(-2), this.p.x]);
      this.begin({ wait: 0, style: STYLES[fails % STYLES.length] });
    }
  }

  begin(c) {
    this.d = newDrive(this.stepN, c.wait, c.style);
    this.mode = 'go';
    this.attempts++;
  }

  // Probe running jumps or ring releases first, then search by wait time. Skilled climbers go through the styles in their usual order; the rest in their own.
  candidates(n) {
    let o = this.order.get(n);
    if (!o) {
      const styles = STYLES.slice();
      const sk = this.persona.skill;
      if (sk < 0.9) {
        for (let i = styles.length - 1; i > 0; i--) {
          if (this.rng() < 0.5 * (1 - sk)) { const j = Math.floor(this.rng() * (i + 1)); [styles[i], styles[j]] = [styles[j], styles[i]]; }
        }
      }
      const from = this.route[n].from;
      const A = this.level.platforms[from];
      if (this.level.hazards.some((z) => Math.abs(z.y + z.h - A.y) < 4 && z.x + z.w >= A.x && z.x <= A.x + A.w)) {
        for (const hopV of [620, 580, 540, 490]) for (const st of styles.filter((_, i) => i % 4 === 0)) styles.push({ ...st, hopV });
      }
      o = [];
      if (!this.route[n].rings.length) {
        for (const land of [0, -32, 32]) o.push([0,{...STYLES[0],land,running:true}]);
      } else {
        // Sample distinct releases before closely related timing variants.
        for (const len of [3,40,110]) o.push([0,{...STYLES[0],len}]);
      }
      for (const wait of WAITS) for (const style of styles) o.push([wait, style]);
      this.order.set(n, o);
    }
    return o;
  }
}
